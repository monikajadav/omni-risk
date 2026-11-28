"""
Omni-Global Intelligence (OGI) — FastAPI Application
=====================================================

Entry point for the OGI backend engine.

Endpoints:
    GET  /api/health              — System health check
    GET  /api/job-status/{job_id} — Check status of background processing
    POST /api/upload-schedules    — Accept CSV, return job_id, process async

Run:
    uvicorn main:app --reload --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import io
import logging
import sys
import uuid
from typing import Any, Dict
from contextlib import asynccontextmanager

import pandas as pd
from fastapi import BackgroundTasks, FastAPI, HTTPException, UploadFile, File, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from models import ErrorResponse, HealthResponse, UploadResponse
from services.pipeline import process_csv_pipeline

# ---------------------------------------------------------------------------
# Logging Configuration
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger("ogi.main")

# ---------------------------------------------------------------------------
# Job Status Store
# ---------------------------------------------------------------------------

# In-memory dictionary to track job statuses.
# In a real production app, this would be backed by Redis or Supabase.
job_status_store: Dict[str, Dict[str, Any]] = {}

# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Log engine startup and shutdown."""
    logger.info("=" * 60)
    logger.info("  Omni-Global Intelligence Engine v0.1.0")
    logger.info("  Status: ONLINE")
    logger.info("=" * 60)
    yield
    logger.info("Omni-Global Intelligence Engine shutting down.")

# ---------------------------------------------------------------------------
# FastAPI Application & Rate Limiting
# ---------------------------------------------------------------------------

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="Omni-Global Intelligence Engine",
    description=(
        "Autonomous agentic AI backend for predictive supply-chain "
        "risk management. Accepts CSV schedule uploads, performs "
        "deterministic analysis, and spawns intelligence agents."
    ),
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ---------------------------------------------------------------------------
# CORS Middleware
# ---------------------------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",   # Next.js dev server
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"], # Scoped methods (BUG-23 mitigation)
    allow_headers=["*"], # Fine for now, typically restrict to Authorization, Content-Type
)

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

MAX_FILE_SIZE_MB: int = 10
MAX_FILE_SIZE_BYTES: int = MAX_FILE_SIZE_MB * 1024 * 1024

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health check",
)
async def health_check() -> HealthResponse:
    """Return the current health status of the OGI engine."""
    return HealthResponse()


@app.get(
    "/api/job-status/{job_id}",
    tags=["System"],
    summary="Get Job Status",
)
async def get_job_status(job_id: str):
    """Retrieve the status of a background processing job."""
    if job_id not in job_status_store:
        raise HTTPException(status_code=404, detail="Job ID not found")
    return job_status_store[job_id]


@app.post(
    "/api/upload-schedules",
    response_model=UploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid file upload."},
        413: {"model": ErrorResponse, "description": "File too large."},
        422: {"model": ErrorResponse, "description": "CSV parsing failure."},
        429: {"model": ErrorResponse, "description": "Rate limit exceeded."},
    },
    tags=["Ingestion"],
    summary="Upload a supply-chain schedule CSV",
)
@limiter.limit("5/minute")
async def upload_schedules(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(
        ...,
        description="CSV file containing supply-chain schedule data.",
    ),
) -> UploadResponse:
    """
    Accept a CSV upload, validate it, and dispatch asynchronous processing.
    """

    # --- File extension validation -------------------------------------------
    filename: str = file.filename or ""
    if not filename.lower().endswith(".csv"):
        logger.warning("Rejected upload: invalid extension for '%s'.", filename)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Invalid file type: '{filename}'. "
                "Only .csv files are accepted."
            ),
        )

    # --- File size validation (Pre-read check using Content-Length) ----------
    content_length = request.headers.get('content-length')
    if content_length and int(content_length) > MAX_FILE_SIZE_BYTES:
         size_mb = round(int(content_length) / (1024 * 1024), 2)
         logger.warning(
            "Rejected upload (Header check): file too large (%s MB) for '%s'.",
            size_mb,
            filename,
        )
         raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                f"File size ({size_mb} MB) exceeds the maximum "
                f"allowed size of {MAX_FILE_SIZE_MB} MB."
            ),
        )

    # --- Read file contents --------------------------------------------------
    try:
        raw_bytes: bytes = await file.read()
    except Exception as exc:
        logger.error("Failed to read uploaded file: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to read the uploaded file.",
        ) from exc

    # --- File size validation (Post-read check just in case) -----------------
    if len(raw_bytes) > MAX_FILE_SIZE_BYTES:
        size_mb = round(len(raw_bytes) / (1024 * 1024), 2)
        logger.warning(
            "Rejected upload: file too large (%s MB) for '%s'.",
            size_mb,
            filename,
        )
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                f"File size ({size_mb} MB) exceeds the maximum "
                f"allowed size of {MAX_FILE_SIZE_MB} MB."
            ),
        )

    # --- CSV Parsing ---------------------------------------------------------
    try:
        dataframe: pd.DataFrame = pd.read_csv(io.BytesIO(raw_bytes))
    except pd.errors.EmptyDataError:
        logger.warning("Rejected upload: CSV file '%s' is empty.", filename)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The uploaded CSV file is empty.",
        )
    except pd.errors.ParserError as exc:
        logger.warning(
            "Rejected upload: CSV parsing error for '%s': %s",
            filename,
            exc,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to parse CSV: {exc}",
        )
    except Exception as exc:
        logger.error(
            "Unexpected error parsing CSV '%s': %s",
            filename,
            exc,
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="An unexpected error occurred while parsing the CSV file.",
        ) from exc

    if dataframe.empty:
        logger.warning("Rejected upload: CSV '%s' contains no data rows.", filename)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The uploaded CSV file contains headers but no data rows.",
        )

    # --- Generate Job ID & Dispatch ------------------------------------------
    job_id: str = str(uuid.uuid4())
    
    # Initialize job status
    job_status_store[job_id] = {
        "status": "processing",
        "stage": "started",
        "progress": 0,
        "message": "Job enqueued"
    }

    logger.info(
        "Upload accepted | job_id=%s | file=%s | rows=%d | cols=%d | size=%d bytes",
        job_id,
        filename,
        len(dataframe),
        len(dataframe.columns),
        len(raw_bytes),
    )

    background_tasks.add_task(process_csv_pipeline, dataframe, job_id, job_status_store)

    return UploadResponse(status="accepted", job_id=job_id)
