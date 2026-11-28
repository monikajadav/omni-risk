"""
Omni-Global Intelligence (OGI) — Supabase Database Client
==========================================================

Initializes and exports a production-grade Supabase client instance.
Reads credentials from environment variables with strict validation.

Environment Variables Required:
    SUPABASE_URL              — Project URL from Supabase dashboard
    SUPABASE_SERVICE_ROLE_KEY — Service role key (NOT the anon key)
"""

from __future__ import annotations

import logging
import sys
from typing import Optional

from dotenv import load_dotenv
from supabase import Client, create_client

import os

# ---------------------------------------------------------------------------
# Logging Configuration
# ---------------------------------------------------------------------------

logger = logging.getLogger("ogi.database")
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
# Environment Loading
# ---------------------------------------------------------------------------

load_dotenv()

_REQUIRED_ENV_VARS: list[str] = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
]


def _validate_environment() -> dict[str, str]:
    """
    Validate that all required Supabase environment variables are present
    and non-empty.

    Returns:
        dict[str, str]: Mapping of variable name → value.

    Raises:
        EnvironmentError: If any required variable is missing or blank.
    """
    env_values: dict[str, str] = {}
    missing: list[str] = []

    for var in _REQUIRED_ENV_VARS:
        value: Optional[str] = os.getenv(var)
        if not value or value.strip() == "":
            missing.append(var)
        else:
            env_values[var] = value.strip()

    if missing:
        error_msg = (
            f"Missing required environment variable(s): {', '.join(missing)}. "
            f"Please set them in your .env file or system environment."
        )
        logger.critical(error_msg)
        raise EnvironmentError(error_msg)

    logger.info("Environment variables validated successfully.")
    return env_values


# ---------------------------------------------------------------------------
# Supabase Client Factory
# ---------------------------------------------------------------------------

_supabase_client: Optional[Client] = None

def get_supabase_client() -> Client:
    """
    Create and cache a Supabase client singleton.

    Maintains a module-level instance to allow reconnection without
    the permanent failure trap of lru_cache.

    Returns:
        Client: An authenticated Supabase client.

    Raises:
        EnvironmentError: If required env vars are missing.
        ConnectionError: If the Supabase client fails to initialise.
    """
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    env = _validate_environment()

    supabase_url: str = env["SUPABASE_URL"]
    supabase_key: str = env["SUPABASE_SERVICE_ROLE_KEY"]

    try:
        client: Client = create_client(supabase_url, supabase_key)
        logger.info(
            "Supabase client initialised successfully. URL: %s",
            supabase_url[:40] + "..." if len(supabase_url) > 40 else supabase_url,
        )
        _supabase_client = client
        return client

    except Exception as exc:
        error_msg = f"Failed to initialise Supabase client: {exc}"
        logger.critical(error_msg, exc_info=True)
        raise ConnectionError(error_msg) from exc


# ---------------------------------------------------------------------------
# Module-level convenience export
# ---------------------------------------------------------------------------
# Usage:  from database import supabase
#
# NOTE: This will raise at import-time if env vars are missing.
# For deferred initialisation, import ``get_supabase_client`` instead.
# ---------------------------------------------------------------------------

try:
    supabase: Client = get_supabase_client()
except (EnvironmentError, ConnectionError) as _init_err:
    logger.critical(
        "Supabase client failed to initialize at import time: %s. "
        "Halting application startup to prevent silent data loss.",
        _init_err,
    )
    # Fail fast if database connection fails on startup to prevent silent data loss (BUG-18)
    raise RuntimeError("Critical: Supabase connection failed at startup.") from _init_err
