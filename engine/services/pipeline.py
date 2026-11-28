"""
Omni-Global Intelligence (OGI) — Data Pipeline
==============================================

Executes the asynchronous processing pipeline:
FastAPI -> CSV -> Supabase -> AI Agents -> Supabase Updates
"""

import logging
import sys
from typing import Any, Dict, List

import pandas as pd

from database import supabase
from services.agents import run_omni_intelligence
from services.schemas import RiskAssessmentOutput

# ---------------------------------------------------------------------------
# Logging Configuration
# ---------------------------------------------------------------------------

logger = logging.getLogger("ogi.pipeline")
logger.setLevel(logging.INFO)

if not logger.handlers:
    _handler = logging.StreamHandler(sys.stdout)
    _handler.setFormatter(
        logging.Formatter(
            fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
    )
    logger.addHandler(_handler)

# ---------------------------------------------------------------------------
# Pipeline Function
# ---------------------------------------------------------------------------

def process_csv_pipeline(dataframe: pd.DataFrame, job_id: str, job_status_store: Dict[str, Dict[str, Any]]) -> None:
    """
    Main asynchronous pipeline to process uploaded CSV data.
    """
    logger.info("Pipeline START | Processing %d CSV rows for job %s", len(dataframe), job_id)
    
    def update_job(status: str, stage: str, progress: int, message: str):
        job_status_store[job_id] = {
            "status": status,
            "stage": stage,
            "progress": progress,
            "message": message
        }

    # ------------------------------------------------------------------
    # Stage 0: Validation
    # ------------------------------------------------------------------
    update_job("processing", "validation", 10, "Validating CSV schema")
    
    cols = set(dataframe.columns)
    
    # We need either 'supplier' or 'supplier_id'
    if "supplier" not in cols and "supplier_id" not in cols:
        err_msg = "CSV missing required column: supplier or supplier_id"
        logger.error(err_msg)
        update_job("failed", "validation", 10, err_msg)
        return

    # ------------------------------------------------------------------
    # Stage 1: Baseline Upsert
    # ------------------------------------------------------------------
    logger.info("Stage 1 START | Baseline upsert")
    update_job("processing", "baseline_upsert", 30, "Upserting baseline records")
    
    processed_supplier_ids = []

    for index, row in dataframe.iterrows():
        try:
            # Handle potential nulls and extract fields safely
            supplier = str(row.get("supplier_id", row.get("supplier", ""))).strip()
            if supplier == "nan":
                supplier = ""
                
            country = str(row.get("country", "")).strip()
            if country == "nan":
                country = ""
                
            actual_delivery_date = str(row.get("actual_delivery_date", "")).strip()
            if actual_delivery_date == "nan":
                actual_delivery_date = ""

            if not supplier:
                logger.warning("Stage 1 | Row %d skipped due to missing supplier.", index)
                continue

            # Determine risk category
            if not actual_delivery_date:
                schedule_risk_category = "In Transit"
            else:
                schedule_risk_category = "Low"

            payload = {
                "supplier_id": supplier,
                "schedule_risk_category": schedule_risk_category,
                "overall_score": 0.0,
                "political_risk_score": 0,
                "weather_risk_score": 0,
                "predicted_delay_days": 0,
                "agent_rationale": "Baseline entry created.",
                "is_fallback": False
            }

            if country:
                payload["country"] = country

            if supabase is None:
                logger.error("Stage 1 | Supabase client not initialized. Skipping insertion.")
                continue

            # UPSERT to avoid duplicates (BUG-13)
            response = supabase.table("risk_assessments").upsert(
                payload, on_conflict="supplier_id"
            ).execute()
            
            data = response.data
            
            if data and len(data) > 0:
                record_id = data[0].get("id")
                processed_supplier_ids.append(supplier)
                logger.info("Stage 1 | Upserted baseline record ID: %s for supplier: %s", record_id, supplier)
            else:
                logger.warning("Stage 1 | Upsert returned no data for supplier: %s", supplier)

        except Exception as exc:
            logger.error("Stage 1 | Error upserting row %d: %s", index, exc, exc_info=True)
            continue
            
    logger.info("Stage 1 COMPLETE | Baseline upserts finished")

    # ------------------------------------------------------------------
    # Stage 2: Identify Active Shipments
    # ------------------------------------------------------------------
    logger.info("Stage 2 START | Identifying active shipments")
    update_job("processing", "identify_active", 50, "Identifying active shipments for AI enrichment")
    
    active_shipments: List[Dict[str, Any]] = []
    
    try:
        if supabase is None:
            raise ConnectionError("Supabase client not initialized")
            
        if not processed_supplier_ids:
            logger.warning("No suppliers processed in Stage 1, skipping Stage 2.")
        else:
            # SCOPE QUERY to only the ones we just touched (BUG-14)
            response = supabase.table("risk_assessments").select("id, supplier_id, country").eq(
                "schedule_risk_category", "In Transit"
            ).in_("supplier_id", processed_supplier_ids).execute()
            
            active_shipments = response.data or []
            logger.info("Stage 2 COMPLETE | Found %d active shipments", len(active_shipments))
        
    except Exception as exc:
        logger.error("Stage 2 | Error querying active shipments: %s", exc, exc_info=True)
        update_job("partial_failure", "identify_active", 50, "Failed to query active shipments")

    # ------------------------------------------------------------------
    # Stage 3: AI Enrichment + Upsert
    # ------------------------------------------------------------------
    logger.info("Stage 3 START | AI enrichment and record updates")
    update_job("processing", "ai_enrichment", 70, "Running AI agent intelligence")
    
    success_updates = 0
    total_active = len(active_shipments)
    
    for idx, shipment in enumerate(active_shipments):
        record_id = shipment.get("id")
        supplier_id = shipment.get("supplier_id")
        country = shipment.get("country", "")
        
        if not record_id or not supplier_id:
            logger.warning("Stage 3 | Missing required fields in shipment record: %s", shipment)
            continue
            
        try:
            logger.info("Stage 3 | Running AI intelligence for supplier %s (Record %s)", supplier_id, record_id)
            
            ai_output: RiskAssessmentOutput = run_omni_intelligence(
                supplier_name=supplier_id,
                country=country
            )
            
            # Extract AI predictions
            political_risk_score = ai_output.political_risk_score
            weather_risk_score = ai_output.weather_risk_score
            predicted_delay_days = ai_output.predicted_delay_days
            rationale = ai_output.rationale
            is_fallback = ai_output.is_fallback
            
            # Compute composite score
            overall_score = (political_risk_score + weather_risk_score) / 2.0
            
            update_payload = {
                "political_risk_score": political_risk_score,
                "weather_risk_score": weather_risk_score,
                "predicted_delay_days": predicted_delay_days,
                "agent_rationale": rationale,
                "overall_score": overall_score,
                "is_fallback": is_fallback
            }
            
            # Update the existing record in Supabase
            if supabase is not None:
                response = supabase.table("risk_assessments").update(update_payload).eq("id", record_id).execute()
                
                # Check for successful update (BUG-17)
                if response.data and len(response.data) > 0:
                    logger.info("Stage 3 | Successfully updated record ID %s", record_id)
                    success_updates += 1
                else:
                    logger.warning("Stage 3 | Update executed but no rows affected for record %s", record_id)
            else:
                logger.error("Stage 3 | Supabase client not initialized. Cannot update record %s", record_id)
            
            # Update progress based on loop iteration
            progress = 70 + int((idx + 1) / total_active * 25)
            update_job("processing", "ai_enrichment", progress, f"Enriched {idx+1}/{total_active} records")
            
        except Exception as exc:
            logger.error("Stage 3 | Error enriching or updating record %s: %s", record_id, exc, exc_info=True)
            continue
            
    logger.info("Stage 3 COMPLETE | Successfully processed and updated %d records", success_updates)
    
    final_status = "completed" if success_updates == total_active else "partial_success"
    update_job(final_status, "done", 100, f"Completed. Updated {success_updates}/{total_active} active shipments.")
    logger.info("Pipeline COMPLETE | End of pipeline execution for job %s", job_id)
