"""Import: Vendors from CSV."""

import requests
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, normalize_phone, read_csv_with_header_detection


def run(org_id: str, city_map: dict[str, str]) -> int:
    """Import vendors. Returns count imported."""
    print("  Importing vendors...")

    csv_path = DATA_DIR / "vendors.csv"
    if not csv_path.exists():
        print("  WARNING: vendors.csv not found, skipping")
        return 0

    rows = read_csv_with_header_detection(csv_path)
    imported = 0

    for row in rows:
        name = row.get("name", "") or row.get("vendor_name", "")
        if not name:
            continue

        phone = normalize_phone(row.get("phone", "") or row.get("mobile", ""))

        # Parse categories (comma-separated)
        cats_raw = row.get("categories", "") or row.get("services", "")
        categories = [c.strip().lower() for c in cats_raw.split(",") if c.strip()]

        # Parse cities served
        cities_raw = row.get("cities", "") or row.get("locations", "")
        city_names = [c.strip().lower() for c in cities_raw.split(",") if c.strip()]
        city_ids = [city_map[cn] for cn in city_names if cn in city_map]

        payload = {
            "id": gen_uuid(),
            "org_id": org_id,
            "name": name,
            "phone": phone,
            "categories": categories,
            "cities": city_ids,
            "active": True,
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/vendors",
            json=payload,
            headers=get_supabase_headers(),
        )
        if resp.status_code in (200, 201):
            imported += 1

    print(f"  {imported} vendors imported")
    return imported
