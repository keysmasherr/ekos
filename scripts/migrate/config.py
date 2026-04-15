"""
Configuration for EKOS data migration pipeline.
Reads from environment variables or .env file.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root
env_path = Path(__file__).resolve().parent.parent.parent / ".env"
load_dotenv(env_path)

# Supabase
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")

# Laravel API (read-only booking/villa sync)
LARAVEL_API_BASE_URL = os.getenv("LARAVEL_API_BASE_URL", "")
LARAVEL_API_KEY = os.getenv("LARAVEL_API_KEY", "")

# Paths
DATA_DIR = Path(__file__).resolve().parent / "data"
OUTPUT_DIR = Path(__file__).resolve().parent / "output"

# Ensure output dir exists
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Default org name (first org to create)
DEFAULT_ORG_NAME = "Ekostay"
DEFAULT_ORG_SLUG = "ekostay"

# Migration batch size for bulk inserts
BATCH_SIZE = 100

# Fuzzy match threshold (0-100)
FUZZY_MATCH_THRESHOLD = 80

def get_supabase_headers() -> dict:
    return {
        "apikey": SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }

def get_laravel_headers() -> dict:
    return {
        "Authorization": f"Bearer {LARAVEL_API_KEY}",
        "Accept": "application/json",
    }
