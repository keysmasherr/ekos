"""Import: Historical maintenance records from Excel/CSV (4 years of data)."""

import requests
from pathlib import Path
from config import SUPABASE_URL, get_supabase_headers, DATA_DIR
from utils import (
    gen_uuid, normalize_date, read_csv_with_header_detection,
    find_best_match, IdentityMap,
)

# 13 maintenance category keyword patterns (English + Hindi)
CATEGORY_KEYWORDS = {
    "electrical": [
        "wire", "switch", "bulb", "light", "fan", "mcb", "inverter", "fuse",
        "bijli", "current", "pankha", "tubelight",
    ],
    "plumbing": [
        "pipe", "tap", "leak", "drain", "flush", "geyser", "water", "toilet",
        "nalkaa", "nal", "pani", "bahna", "commode",
    ],
    "pool": ["pool", "chlorine", "pump", "filter", "jacuzzi", "swimming"],
    "ac": [
        "ac", "air conditioner", "split", "cooling", "compressor", "hvac", "thanda",
    ],
    "paint": [
        "paint", "wall", "crack", "damp", "seepage", "whitewash", "rang", "deewar",
    ],
    "garden": [
        "garden", "plant", "lawn", "tree", "hedge", "landscaping", "bagicha", "paudha",
    ],
    "pest": [
        "pest", "termite", "cockroach", "ant", "mosquito", "rat", "fumigation",
        "keeda", "makoda", "chuha",
    ],
    "furniture": [
        "chair", "table", "bed", "sofa", "mattress", "cupboard", "door", "window",
        "wardrobe", "kursi", "palang", "darwaza",
    ],
    "cleaning": [
        "clean", "stain", "mold", "dust", "sanitize", "deep clean", "dirty",
        "safai", "saaf", "ganda",
    ],
    "appliances": [
        "tv", "refrigerator", "microwave", "washing machine", "dishwasher",
        "oven", "fridge", "mixer",
    ],
    "linen": [
        "towel", "bedsheet", "pillow", "curtain", "blanket",
        "tauliya", "chaadar", "takiya",
    ],
    "structural": [
        "roof", "floor", "tile", "plaster", "foundation", "column", "chhat", "zameen",
    ],
}


def auto_categorize(text: str) -> str:
    """Auto-categorize maintenance text using keyword matching."""
    text_lower = text.lower()
    best_category = "other"
    best_hits = 0

    for category, keywords in CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in text_lower)
        if hits > best_hits:
            best_hits = hits
            best_category = category

    return best_category


def run(
    org_id: str,
    villa_map: IdentityMap,
    staff_map: IdentityMap,
) -> dict:
    """Import historical maintenance records. Returns stats."""
    print("  Importing maintenance records...")

    stats = {"imported": 0, "skipped": 0, "auto_categorized": 0, "uncategorized": 0}

    # Look for CSV or Excel exports in data dir
    csv_files = list(DATA_DIR.glob("*maintenance*.csv")) + list(DATA_DIR.glob("*Maintenance*.csv"))
    if not csv_files:
        print("  WARNING: No maintenance CSV files found, skipping")
        return stats

    for csv_path in csv_files:
        print(f"  Processing {csv_path.name}...")
        rows = read_csv_with_header_detection(csv_path)

        for row in rows:
            description = (
                row.get("description", "") or row.get("issue", "") or
                row.get("work_done", "") or row.get("details", "")
            )
            title = row.get("title", "") or row.get("subject", "") or description[:100]
            villa_ref = row.get("villa", "") or row.get("villa_name", "") or row.get("property", "")
            staff_ref = row.get("reported_by", "") or row.get("staff", "")
            date_raw = row.get("date", "") or row.get("created_date", "") or row.get("reported_date", "")
            cost = row.get("cost", "") or row.get("amount", "") or "0"
            priority = row.get("priority", "")

            if not description and not title:
                stats["skipped"] += 1
                continue

            # Match villa
            villa_id = villa_map.get(villa_ref)
            if not villa_id:
                stats["skipped"] += 1
                continue

            # Match staff
            reported_by = staff_map.get(staff_ref)

            # Auto-categorize
            combined_text = f"{title} {description}"
            category = auto_categorize(combined_text)
            if category == "other":
                stats["uncategorized"] += 1
            else:
                stats["auto_categorized"] += 1

            # Parse priority
            p = priority.upper().strip()
            if p not in ("P1", "P2", "P3", "P4"):
                p = "P3"

            # Parse cost
            try:
                total_cost = float(cost.replace(",", "").replace("₹", "").strip())
            except (ValueError, AttributeError):
                total_cost = 0

            created_at = normalize_date(date_raw) or "2024-01-01"

            payload = {
                "id": gen_uuid(),
                "org_id": org_id,
                "villa_id": villa_id,
                "title": title[:200] if title else None,
                "description": description,
                "category": category,
                "priority": p,
                "status": "closed",
                "reported_by": reported_by,
                "material_cost": total_cost,
                "source": "migration",
                "created_at": f"{created_at}T00:00:00+05:30",
                "resolved_at": f"{created_at}T12:00:00+05:30",
            }

            resp = requests.post(
                f"{SUPABASE_URL}/rest/v1/maintenance_tickets",
                json=payload,
                headers=get_supabase_headers(),
            )
            if resp.status_code in (200, 201):
                stats["imported"] += 1
            else:
                stats["skipped"] += 1

    total = stats["auto_categorized"] + stats["uncategorized"]
    pct = (stats["auto_categorized"] / total * 100) if total > 0 else 0
    print(f"  Maintenance: {stats['imported']} imported, {stats['skipped']} skipped, {pct:.0f}% auto-categorized")
    return stats
