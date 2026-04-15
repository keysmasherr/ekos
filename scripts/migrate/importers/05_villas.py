"""Import: Villas from All_Locations.csv + Laravel API enrichment."""

import requests
from config import (
    SUPABASE_URL, get_supabase_headers, DATA_DIR,
    LARAVEL_API_BASE_URL, get_laravel_headers,
)
from utils import (
    gen_uuid, read_csv_with_header_detection,
    find_best_match, IdentityMap,
)


def fetch_laravel_villas() -> dict[str, dict]:
    """Fetch villa data from Laravel API for enrichment. Returns {name_lower: data}."""
    if not LARAVEL_API_BASE_URL:
        return {}
    try:
        resp = requests.get(
            f"{LARAVEL_API_BASE_URL}/api/villas",
            headers=get_laravel_headers(),
            timeout=30,
        )
        resp.raise_for_status()
        villas = resp.json()
        if isinstance(villas, dict):
            villas = villas.get("data", [])
        return {v.get("name", "").lower(): v for v in villas if v.get("name")}
    except Exception as e:
        print(f"  WARN: Laravel API fetch failed: {e}")
        return {}


def run(
    org_id: str,
    city_map: dict[str, str],
    homeowner_map: IdentityMap,
) -> IdentityMap:
    """Import villas. Returns identity map {source_name_or_id: ekos_uuid}."""
    print("  Importing villas...")

    id_map = IdentityMap()
    csv_path = DATA_DIR / "All_Locations.csv"

    if not csv_path.exists():
        print("  WARNING: All_Locations.csv not found, skipping")
        return id_map

    rows = read_csv_with_header_detection(csv_path)
    laravel_data = fetch_laravel_villas()
    imported = 0

    # Build homeowner name→id map for fuzzy matching
    # We'll need the homeowner names from the DB or CSV
    homeowner_names: dict[str, str] = {}

    for i, row in enumerate(rows):
        name = row.get("name", "") or row.get("villa_name", "") or row.get("property_name", "")
        city_raw = row.get("city", "") or row.get("location", "")
        address = row.get("address", "")
        bedrooms = row.get("bedrooms", "") or row.get("bedroom_count", "")
        property_type = row.get("property_type", "") or row.get("type", "")
        owner_name = row.get("owner", "") or row.get("homeowner", "")
        source_id = row.get("id", "") or name

        if not name:
            continue

        # Match city
        city_id = None
        city_lower = city_raw.strip().lower()
        city_id = city_map.get(city_lower)
        if not city_id:
            for cname, cid in city_map.items():
                if city_lower in cname or cname in city_lower:
                    city_id = cid
                    break

        if not city_id:
            # Default to first city if can't match
            city_id = list(city_map.values())[0] if city_map else None

        # Enrich from Laravel API
        laravel = laravel_data.get(name.lower(), {})
        latitude = laravel.get("latitude") or row.get("latitude") or None
        longitude = laravel.get("longitude") or row.get("longitude") or None
        amenities = laravel.get("amenities", [])

        # Parse bedroom count
        try:
            bedroom_count = int(bedrooms) if bedrooms else (laravel.get("bedrooms") or 1)
        except ValueError:
            bedroom_count = 1

        # Normalize property type
        ptype = (property_type or "villa").lower()
        if ptype not in ("villa", "cottage", "apartment", "farmhouse"):
            ptype = "villa"

        villa_id = gen_uuid()
        payload = {
            "id": villa_id,
            "org_id": org_id,
            "name": name,
            "city_id": city_id,
            "address": address or None,
            "latitude": float(latitude) if latitude else None,
            "longitude": float(longitude) if longitude else None,
            "bedroom_count": bedroom_count,
            "property_type": ptype,
            "amenities": amenities if isinstance(amenities, list) else [],
            "status": "active",
            "health_score": 70.00,
            "geo_fence_radius_m": 500,
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/villas",
            json=payload,
            headers=get_supabase_headers(),
        )

        if resp.status_code in (200, 201):
            id_map.add(str(source_id), villa_id)
            imported += 1
        else:
            print(f"  WARN: Failed to import villa '{name}': {resp.status_code}")

    print(f"  {imported} villas imported")
    return id_map
