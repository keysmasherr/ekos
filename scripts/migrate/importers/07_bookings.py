"""Import: Historical bookings from Laravel API."""

import requests
from config import (
    SUPABASE_URL, get_supabase_headers,
    LARAVEL_API_BASE_URL, get_laravel_headers, BATCH_SIZE,
)
from utils import gen_uuid, normalize_datetime, normalize_phone, IdentityMap, find_best_match


def run(org_id: str, villa_map: IdentityMap) -> int:
    """Import bookings from Laravel API. Returns count imported."""
    print("  Importing bookings...")

    if not LARAVEL_API_BASE_URL:
        print("  WARNING: LARAVEL_API_BASE_URL not set, skipping booking import")
        return 0

    # Build villa name→id lookup for matching
    # villa_map is {source_name_or_id: ekos_uuid}

    imported = 0
    page = 1

    while True:
        try:
            resp = requests.get(
                f"{LARAVEL_API_BASE_URL}/api/bookings",
                params={"from": "2022-01-01", "to": "2026-04-14", "page": page, "per_page": BATCH_SIZE},
                headers=get_laravel_headers(),
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()
            bookings = data.get("data", data) if isinstance(data, dict) else data

            if not bookings:
                break

            for b in bookings:
                villa_name = b.get("villa_name", "") or b.get("property_name", "")
                villa_id = villa_map.get(str(b.get("villa_id", "")))

                # Try matching by name if ID doesn't work
                if not villa_id and villa_name:
                    villa_id = villa_map.get(villa_name)

                if not villa_id:
                    continue  # Can't import without a villa

                # Map source name
                source = (b.get("source", "") or b.get("channel", "")).lower()
                if source not in ("airbnb", "booking", "mmt", "direct", "website", "other"):
                    source = "other"

                # Map status
                status = (b.get("status", "") or "confirmed").lower()
                if status not in ("confirmed", "cancelled", "checked_in", "checked_out", "no_show"):
                    status = "confirmed"

                payload = {
                    "id": gen_uuid(),
                    "org_id": org_id,
                    "villa_id": villa_id,
                    "guest_name": b.get("guest_name"),
                    "guest_phone": normalize_phone(b.get("guest_phone", "")),
                    "check_in": normalize_datetime(b.get("check_in", "")) or b.get("check_in"),
                    "check_out": normalize_datetime(b.get("check_out", "")) or b.get("check_out"),
                    "source": source,
                    "status": status,
                    "total_amount": float(b.get("amount", 0) or 0),
                    "guest_count": int(b.get("guest_count", 1) or 1),
                    "special_requests": b.get("special_requests"),
                    "laravel_booking_id": str(b.get("id", "")),
                    "synced_at": "now()",
                }

                post_resp = requests.post(
                    f"{SUPABASE_URL}/rest/v1/bookings",
                    json=payload,
                    headers=get_supabase_headers(),
                )
                if post_resp.status_code in (200, 201):
                    imported += 1

            # Check for pagination
            if isinstance(data, dict) and data.get("next_page_url"):
                page += 1
            else:
                break

        except Exception as e:
            print(f"  WARN: Booking import page {page} failed: {e}")
            break

    print(f"  {imported} bookings imported")
    return imported
