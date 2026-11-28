"""
Omni-Global Intelligence (OGI) — AI Agents
==========================================

Initialises and coordinates the Groq-powered LangChain agents for
supply chain risk analysis.
"""

import logging
import os
import sys
from typing import Optional, Dict, Any
import json
import httpx

from dotenv import load_dotenv
from langchain_core.prompts import PromptTemplate
from langchain_groq import ChatGroq
from tenacity import retry, stop_after_attempt, wait_exponential

from services.schemas import RiskAssessmentOutput

# ---------------------------------------------------------------------------
# Logging Configuration
# ---------------------------------------------------------------------------

logger = logging.getLogger("ogi.agents")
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
# Environment Setup
# ---------------------------------------------------------------------------

load_dotenv()

GROQ_API_KEY: Optional[str] = os.getenv("GROQ_API_KEY")
NEWS_API_KEY: Optional[str] = os.getenv("NEWS_API_KEY")
WEATHER_API_KEY: Optional[str] = os.getenv("WEATHER_API_KEY")


if not GROQ_API_KEY or GROQ_API_KEY.strip() == "":
    error_msg = "Missing required environment variable: GROQ_API_KEY"
    logger.critical(error_msg)
    raise EnvironmentError(error_msg)

# ---------------------------------------------------------------------------
# LLM Initialisation
# ---------------------------------------------------------------------------

llm = ChatGroq(
    model="llama-3.3-70b-versatile",
    temperature=0,
    max_tokens=512,
    api_key=GROQ_API_KEY
)

# ---------------------------------------------------------------------------
# Prompt Template
# ---------------------------------------------------------------------------

RISK_AGENT_PROMPT = PromptTemplate(
    template=(
        "You are a senior global supply chain risk analyst.\n"
        "Analyze the supply chain risk for the following supplier based on the provided real-world intelligence.\n\n"
        "Supplier Name: {supplier_name}\n"
        "Country: {country}\n\n"
        "--- GEOPOLITICAL INTELLIGENCE ---\n"
        "{news_data}\n\n"
        "--- METEOROLOGICAL INTELLIGENCE ---\n"
        "{weather_data}\n\n"
        "Instructions:\n"
        "1. Assess the geopolitical risk score (0-100) based on the news data.\n"
        "2. Assess the weather risk score (0-100) based on the weather data.\n"
        "3. A severe weather or political event should result in 5–15 predicted_delay_days.\n"
        "4. Normal conditions should result in 0 predicted_delay_days.\n"
        "5. Provide a rationale of maximum 3 sentences explaining the risk scores, explicitly citing the intelligence provided.\n"
    ),
    input_variables=["supplier_name", "country", "news_data", "weather_data"],
)

# ---------------------------------------------------------------------------
# External API Clients
# ---------------------------------------------------------------------------

def fetch_geopolitical_intelligence(country: str) -> str:
    """Fetch recent news for the given country using NewsAPI."""
    if not NEWS_API_KEY:
         logger.warning("NEWS_API_KEY not set. Skipping geopolitical intelligence fetch.")
         return "No geopolitical data available."
    
    try:
        with httpx.Client(timeout=5.0) as client:
            response = client.get(
                "https://newsapi.org/v2/everything",
                params={
                    "q": f'"{country}" AND (protest OR strike OR conflict OR crisis OR election)',
                    "sortBy": "publishedAt",
                    "language": "en",
                    "pageSize": 3,
                    "apiKey": NEWS_API_KEY
                }
            )
            response.raise_for_status()
            data = response.json()
            articles = data.get("articles", [])
            if not articles:
                 return f"No significant geopolitical events reported recently for {country}."
            
            summaries = []
            for a in articles:
                title = a.get("title", "")
                desc = a.get("description", "")
                if title or desc:
                    summaries.append(f"- {title}: {desc}")
            return "\n".join(summaries)
    except Exception as e:
         logger.error("Failed to fetch geopolitical intelligence: %s", e)
         return "Failed to fetch geopolitical data."

def fetch_weather_intelligence(country: str) -> str:
    """Fetch current weather alerts/conditions for the given country using WeatherAPI."""
    if not WEATHER_API_KEY:
         logger.warning("WEATHER_API_KEY not set. Skipping weather intelligence fetch.")
         return "No weather data available."
    
    try:
         with httpx.Client(timeout=5.0) as client:
            response = client.get(
                "http://api.weatherapi.com/v1/current.json",
                params={
                    "q": country,
                    "key": WEATHER_API_KEY
                }
            )
            response.raise_for_status()
            data = response.json()
            current = data.get("current", {})
            condition = current.get("condition", {}).get("text", "Unknown")
            temp = current.get("temp_c", "Unknown")
            wind = current.get("wind_kph", "Unknown")
            return f"Current condition: {condition}. Temperature: {temp}°C. Wind: {wind} kph."
    except Exception as e:
         logger.error("Failed to fetch weather intelligence: %s", e)
         return "Failed to fetch weather data."

# ---------------------------------------------------------------------------
# Agent Functions
# ---------------------------------------------------------------------------

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
def _invoke_llm(supplier_name: str, country: str, news_data: str, weather_data: str) -> RiskAssessmentOutput:
    """Invokes the LLM with structured output, wrapped in retry logic."""
    # Use standard with_structured_output which internally handles Pydantic correctly
    chain = RISK_AGENT_PROMPT | llm.with_structured_output(RiskAssessmentOutput)
    return chain.invoke({
        "supplier_name": supplier_name,
        "country": country,
        "news_data": news_data,
        "weather_data": weather_data
    })


def run_omni_intelligence(supplier_name: str, country: str) -> RiskAssessmentOutput:
    """
    Run the AI risk analysis agent for a given supplier and country.
    
    Args:
        supplier_name: Name of the supplier or origin point.
        country: The country where the supplier is located.
        
    Returns:
        RiskAssessmentOutput: Structured risk scores and rationale.
    """
    logger.info("Agent starting analysis | supplier_name='%s' | country='%s'", supplier_name, country)
    
    try:
        # Agent 1: Geopolitical Data Collection
        news_data = fetch_geopolitical_intelligence(country)
        
        # Agent 2: Weather Data Collection
        weather_data = fetch_weather_intelligence(country)

        # Synthesis: LLM Reasoning
        result = _invoke_llm(supplier_name, country, news_data, weather_data)
        
        logger.info("Agent analysis successful | supplier_name='%s'", supplier_name)
        return result
        
    except Exception as exc:
        logger.error(
            "Agent analysis failed | supplier_name='%s' | country='%s' | Error: %s", 
            supplier_name, 
            country, 
            exc, 
            exc_info=True
        )
        
        # Return fallback response
        logger.warning("Returning fallback response | supplier_name='%s'", supplier_name)
        return RiskAssessmentOutput(
            political_risk_score=25,
            weather_risk_score=25,
            predicted_delay_days=0,
            rationale="Fallback response generated due to temporary AI service limitation.",
            is_fallback=True
        )
