"""Import: Cities from CSV or hardcoded list."""

import requests
from pathlib import Path
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, read_csv_with_header_detection

# Ekostay operates in these 12 cities (fallback if no CSV)
DEFAULT_CITIES = [
    {"name": "Goa", "region": "West"},
    {"name": "Lonavala", "region": "West"},
    {"name": "Alibaug", "region": "West"},
    {"name": "Karjat", "region": "West"},
    {"name": "Mahabaleshwar", "region": "West"},
    {"name": "Igatpuri", "region": "West"},
    {"name": "Panchgani", "region": "West"},
    {"name": "Nashik", "region": "West"},
    {"name": "Udaipur", "region": "North"},
    {"name": "Jaipur", "region": "North"},
    {"name": "Kasauli", "region": "North"},
    {"name": "Ooty", "region": "South"},
]


def run(org_id: str) -> dict[str, str]:
    """Import cities. Returns {city_name_lower: city_id} mapping."""
    print("  Importing cities...")

    city_map: dict[str, str] = {}
    csv_path = DATA_DIR / "cities.csv"

    if csv_path.exists():
        rows = read_csv_with_header_detection(csv_path)
        cities = [{"name": r.get("name", ""), "region": r.get("region", "")} for r in rows if r.get("name")]
    else:
        cities = DEFAULT_CITIES

    for city in cities:
        city_id = gen_uuid()
        payload = {
            "id": city_id,
            "org_id": org_id,
            "name": city["name"],
            "region": city.get("region", ""),
            "timezone": "Asia/Kolkata",
        }
        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/cities",
            json=payload,
            headers=get_supabase_headers(),
        )
        resp.raise_for_status()
        city_map[city["name"].lower()] = city_id

    print(f"  {len(city_map)} cities imported")
    return city_map
