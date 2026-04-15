"""Import: Staff from All_Employee_Masters.csv."""

import requests
from pathlib import Path
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR, BATCH_SIZE
from utils import (
    gen_uuid, normalize_phone, normalize_date,
    read_csv_with_header_detection, find_best_match, IdentityMap,
)

# Zoho role → EKOS role mapping
ROLE_MAP = {
    "caretaker": "caretaker",
    "care taker": "caretaker",
    "property caretaker": "caretaker",
    "housekeeping": "housekeeping",
    "housekeeper": "housekeeping",
    "maintenance": "maintenance_tech",
    "maintenance technician": "maintenance_tech",
    "technician": "maintenance_tech",
    "team lead": "team_lead",
    "team leader": "team_lead",
    "supervisor": "team_lead",
    "manager": "regional_manager",
    "regional manager": "regional_manager",
    "area manager": "regional_manager",
    "city head": "city_head",
    "city manager": "city_head",
    "founder": "founder",
    "director": "founder",
    "co-founder": "founder",
}


def map_role(raw_role: str) -> str:
    """Map raw role string to EKOS role enum."""
    if not raw_role:
        return "caretaker"
    key = raw_role.strip().lower()
    return ROLE_MAP.get(key, "caretaker")


def run(org_id: str, city_map: dict[str, str]) -> IdentityMap:
    """Import staff. Returns identity map {source_row_index: ekos_uuid}."""
    print("  Importing staff...")

    id_map = IdentityMap()
    csv_path = DATA_DIR / "All_Employee_Masters.csv"

    if not csv_path.exists():
        print("  WARNING: All_Employee_Masters.csv not found, skipping")
        return id_map

    rows = read_csv_with_header_detection(csv_path)
    imported = 0
    skipped = 0

    for i, row in enumerate(rows):
        name = row.get("name", "") or row.get("employee_name", "")
        phone_raw = row.get("phone", "") or row.get("mobile", "") or row.get("contact", "")
        role_raw = row.get("role", "") or row.get("designation", "") or row.get("position", "")
        city_raw = row.get("city", "") or row.get("location", "")
        joined_raw = row.get("joined_date", "") or row.get("joining_date", "") or row.get("doj", "")
        zoho_id = row.get("zoho_id", "") or row.get("id", "") or str(i)

        if not name:
            skipped += 1
            continue

        phone = normalize_phone(phone_raw)
        role = map_role(role_raw)
        joined_date = normalize_date(joined_raw)

        # Match city
        city_id = None
        if city_raw:
            match = find_best_match(city_raw, {cid: cname for cname, cid in city_map.items()})
            # Note: city_map is {name_lower: id}, we need to reverse for matching
            city_lower = city_raw.strip().lower()
            city_id = city_map.get(city_lower)
            if not city_id:
                # Try fuzzy against city names
                for cname, cid in city_map.items():
                    if city_lower in cname or cname in city_lower:
                        city_id = cid
                        break

        staff_id = gen_uuid()
        payload = {
            "id": staff_id,
            "org_id": org_id,
            "name": name,
            "phone": phone,
            "role": role,
            "city_id": city_id,
            "status": "active",
            "joined_date": joined_date,
            "preferred_language": "hi" if role in ("caretaker", "housekeeping", "maintenance_tech") else "en",
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/staff",
            json=payload,
            headers=get_supabase_headers(),
        )

        if resp.status_code in (200, 201):
            id_map.add(zoho_id, staff_id)
            imported += 1
        else:
            print(f"  WARN: Failed to import staff '{name}': {resp.status_code} {resp.text[:100]}")
            skipped += 1

    print(f"  Staff: {imported} imported, {skipped} skipped")
    return id_map
