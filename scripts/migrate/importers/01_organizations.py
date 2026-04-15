"""Import: Create the Ekostay organization."""

import requests
from config import (
    SUPABASE_URL, get_supabase_headers,
    DEFAULT_ORG_NAME, DEFAULT_ORG_SLUG,
)
from utils import gen_uuid


def run() -> str:
    """Create the default org. Returns the org_id."""
    print("  Creating organization...")

    org_id = gen_uuid()
    payload = {
        "id": org_id,
        "name": DEFAULT_ORG_NAME,
        "slug": DEFAULT_ORG_SLUG,
        "settings": {
            "timezone": "Asia/Kolkata",
            "currency": "INR",
            "attendance_window": {"start": 6, "end": 9, "late_cutoff": 10},
            "geo_fence_default_m": 500,
        },
    }

    resp = requests.post(
        f"{SUPABASE_URL}/rest/v1/organizations",
        json=payload,
        headers=get_supabase_headers(),
    )
    resp.raise_for_status()
    print(f"  Organization created: {org_id}")
    return org_id
