"""Import: Inventory templates from CSV or seed defaults."""

import requests
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, read_csv_with_header_detection

DEFAULT_INVENTORY = {
    "name": "Standard Villa Inventory",
    "items": [
        {"item": "Bedsheets (single)", "category": "linen", "min_qty": 4},
        {"item": "Bedsheets (double)", "category": "linen", "min_qty": 4},
        {"item": "Pillow covers", "category": "linen", "min_qty": 8},
        {"item": "Bath towels", "category": "linen", "min_qty": 8},
        {"item": "Hand towels", "category": "linen", "min_qty": 8},
        {"item": "Toilet paper rolls", "category": "consumable", "min_qty": 12},
        {"item": "Hand soap", "category": "consumable", "min_qty": 4},
        {"item": "Shampoo sachets", "category": "consumable", "min_qty": 10},
        {"item": "Floor cleaner (litre)", "category": "cleaning", "min_qty": 2},
        {"item": "Bathroom cleaner (litre)", "category": "cleaning", "min_qty": 2},
        {"item": "Dishwash liquid (litre)", "category": "cleaning", "min_qty": 1},
        {"item": "Garbage bags (pack)", "category": "cleaning", "min_qty": 2},
        {"item": "Mop heads", "category": "cleaning", "min_qty": 2},
        {"item": "Pool chlorine (kg)", "category": "pool", "min_qty": 5},
        {"item": "Light bulbs (LED)", "category": "electrical", "min_qty": 5},
        {"item": "Batteries (AA pack)", "category": "electrical", "min_qty": 2},
        {"item": "First aid kit", "category": "safety", "min_qty": 1},
        {"item": "Fire extinguisher", "category": "safety", "min_qty": 1},
    ],
}


def run(org_id: str) -> int:
    """Import inventory templates. Returns count imported."""
    print("  Importing inventory templates...")

    csv_path = DATA_DIR / "inventory_templates.csv"
    imported = 0

    if csv_path.exists():
        rows = read_csv_with_header_detection(csv_path)
        for row in rows:
            name = row.get("name", "") or row.get("template_name", "")
            if not name:
                continue

            items_raw = row.get("items", "")
            import json
            try:
                items = json.loads(items_raw) if items_raw.startswith("[") else []
            except json.JSONDecodeError:
                items = []

            payload = {
                "id": gen_uuid(),
                "org_id": org_id,
                "name": name,
                "items": items,
                "active": True,
            }
            resp = requests.post(
                f"{SUPABASE_URL}/rest/v1/inventory_templates",
                json=payload,
                headers=get_supabase_headers(),
            )
            if resp.status_code in (200, 201):
                imported += 1
    else:
        payload = {
            "id": gen_uuid(),
            "org_id": org_id,
            **DEFAULT_INVENTORY,
            "active": True,
        }
        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/inventory_templates",
            json=payload,
            headers=get_supabase_headers(),
        )
        if resp.status_code in (200, 201):
            imported += 1

    print(f"  {imported} inventory templates imported")
    return imported
