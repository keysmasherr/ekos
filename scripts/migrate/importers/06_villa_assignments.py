"""Import: Villa-to-staff assignments from CSV."""

import requests
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, read_csv_with_header_detection, find_best_match, IdentityMap


def run(
    org_id: str,
    staff_map: IdentityMap,
    villa_map: IdentityMap,
) -> int:
    """Import villa assignments. Returns count imported."""
    print("  Importing villa assignments...")

    csv_path = DATA_DIR / "villa_assignments.csv"
    if not csv_path.exists():
        print("  WARNING: villa_assignments.csv not found, skipping")
        return 0

    rows = read_csv_with_header_detection(csv_path)
    imported = 0

    for row in rows:
        villa_ref = row.get("villa", "") or row.get("villa_name", "") or row.get("villa_id", "")
        staff_ref = row.get("staff", "") or row.get("staff_name", "") or row.get("staff_id", "")
        role = row.get("role", "") or row.get("assignment_role", "")

        villa_id = villa_map.get(villa_ref)
        staff_id = staff_map.get(staff_ref)

        if not villa_id or not staff_id:
            continue

        # Normalize assignment role
        role_lower = role.lower().strip()
        if "primary" in role_lower or "main" in role_lower:
            assign_role = "primary_caretaker"
        elif "backup" in role_lower:
            assign_role = "backup_caretaker"
        elif "manager" in role_lower:
            assign_role = "manager"
        else:
            assign_role = "primary_caretaker"

        payload = {
            "id": gen_uuid(),
            "villa_id": villa_id,
            "staff_id": staff_id,
            "role": assign_role,
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/villa_assignments",
            json=payload,
            headers=get_supabase_headers(),
        )

        if resp.status_code in (200, 201):
            imported += 1

    print(f"  {imported} villa assignments imported")
    return imported
