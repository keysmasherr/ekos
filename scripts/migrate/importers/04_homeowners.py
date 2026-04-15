"""Import: Homeowners from CSV."""

import requests
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, normalize_phone, read_csv_with_header_detection, IdentityMap


def run(org_id: str) -> IdentityMap:
    """Import homeowners. Returns identity map."""
    print("  Importing homeowners...")

    id_map = IdentityMap()
    csv_path = DATA_DIR / "homeowners.csv"

    if not csv_path.exists():
        print("  WARNING: homeowners.csv not found, skipping")
        return id_map

    rows = read_csv_with_header_detection(csv_path)
    imported = 0

    for i, row in enumerate(rows):
        name = row.get("name", "") or row.get("owner_name", "")
        phone = normalize_phone(row.get("phone", "") or row.get("mobile", ""))
        email = row.get("email", "")
        source_id = row.get("id", "") or str(i)

        if not name:
            continue

        owner_id = gen_uuid()
        payload = {
            "id": owner_id,
            "org_id": org_id,
            "name": name,
            "phone": phone,
            "email": email or None,
            "communication_preference": "whatsapp",
            "report_frequency": "monthly",
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/homeowners",
            json=payload,
            headers=get_supabase_headers(),
        )

        if resp.status_code in (200, 201):
            id_map.add(source_id, owner_id)
            imported += 1

    print(f"  {imported} homeowners imported")
    return id_map
