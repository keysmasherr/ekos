"""Import: SOP templates from CSV or seed defaults."""

import requests
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import gen_uuid, read_csv_with_header_detection

# Default SOP templates if no CSV
DEFAULT_TEMPLATES = [
    {
        "name": "Daily Villa SOP",
        "property_type": "villa",
        "frequency": "daily",
        "items": [
            {"task": "Sweep and mop all floors", "area": "interior"},
            {"task": "Clean all bathrooms", "area": "bathroom"},
            {"task": "Make all beds with fresh linen", "area": "bedroom"},
            {"task": "Check AC units are working", "area": "all"},
            {"task": "Clean kitchen counters and sink", "area": "kitchen"},
            {"task": "Empty all dustbins", "area": "all"},
            {"task": "Check pool chlorine levels", "area": "pool"},
            {"task": "Water garden plants", "area": "outdoor"},
            {"task": "Check all lights and switches", "area": "all"},
            {"task": "Lock all gates and doors at night", "area": "security"},
        ],
    },
    {
        "name": "Weekly Deep Clean SOP",
        "property_type": "villa",
        "frequency": "weekly",
        "items": [
            {"task": "Deep clean all bathrooms with descaler", "area": "bathroom"},
            {"task": "Wash curtains and covers", "area": "bedroom"},
            {"task": "Clean ceiling fans and lights", "area": "all"},
            {"task": "Check and clean AC filters", "area": "all"},
            {"task": "Scrub pool walls", "area": "pool"},
            {"task": "Pest inspection", "area": "all"},
            {"task": "Garden trimming", "area": "outdoor"},
            {"task": "Inventory stock check", "area": "storage"},
        ],
    },
    {
        "name": "Monthly Maintenance SOP",
        "property_type": "villa",
        "frequency": "monthly",
        "items": [
            {"task": "Full electrical inspection", "area": "all"},
            {"task": "Plumbing check for leaks", "area": "all"},
            {"task": "Paint touch-up inspection", "area": "all"},
            {"task": "Furniture condition check", "area": "all"},
            {"task": "Appliance servicing", "area": "kitchen"},
            {"task": "Deep pest control", "area": "all"},
            {"task": "Pool equipment service", "area": "pool"},
        ],
    },
]


def run(org_id: str) -> int:
    """Import SOP templates. Returns count imported."""
    print("  Importing SOP templates...")

    csv_path = DATA_DIR / "sop_templates.csv"
    imported = 0

    if csv_path.exists():
        rows = read_csv_with_header_detection(csv_path)
        for row in rows:
            name = row.get("name", "") or row.get("template_name", "")
            if not name:
                continue

            # Parse items from CSV (comma-separated tasks or JSON)
            items_raw = row.get("items", "") or row.get("tasks", "")
            if items_raw.startswith("["):
                import json
                try:
                    items = json.loads(items_raw)
                except json.JSONDecodeError:
                    items = [{"task": t.strip()} for t in items_raw.split(",") if t.strip()]
            else:
                items = [{"task": t.strip()} for t in items_raw.split(",") if t.strip()]

            payload = {
                "id": gen_uuid(),
                "org_id": org_id,
                "name": name,
                "property_type": row.get("property_type", "villa"),
                "frequency": row.get("frequency", "daily"),
                "items": items,
                "active": True,
            }
            resp = requests.post(
                f"{SUPABASE_URL}/rest/v1/sop_templates",
                json=payload,
                headers=get_supabase_headers(),
            )
            if resp.status_code in (200, 201):
                imported += 1
    else:
        # Seed defaults
        for tmpl in DEFAULT_TEMPLATES:
            payload = {
                "id": gen_uuid(),
                "org_id": org_id,
                **tmpl,
                "active": True,
            }
            resp = requests.post(
                f"{SUPABASE_URL}/rest/v1/sop_templates",
                json=payload,
                headers=get_supabase_headers(),
            )
            if resp.status_code in (200, 201):
                imported += 1

    print(f"  {imported} SOP templates imported")
    return imported
