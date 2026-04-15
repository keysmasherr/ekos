"""Import: Default penalty rules."""

import requests
from config import SUPABASE_URL, get_supabase_headers
from utils import gen_uuid

DEFAULT_RULES = [
    {
        "name": "Late Attendance Fine",
        "trigger_event": "attendance_late",
        "condition": {"after_hour": 9},
        "penalty_type": "fine",
        "amount": 200,
        "auto_approve_threshold": 500,
    },
    {
        "name": "Absent Fine",
        "trigger_event": "attendance_absent",
        "condition": {"no_checkin_by_hour": 10},
        "penalty_type": "fine",
        "amount": 500,
        "auto_approve_threshold": 500,
    },
    {
        "name": "SOP Missed Warning",
        "trigger_event": "sop_missed",
        "condition": {"completion_below_pct": 50},
        "penalty_type": "warning",
        "amount": 0,
        "auto_approve_threshold": 0,
    },
    {
        "name": "SOP Missed Fine",
        "trigger_event": "sop_missed",
        "condition": {"completion_below_pct": 25},
        "penalty_type": "fine",
        "amount": 300,
        "auto_approve_threshold": 500,
    },
    {
        "name": "Guest Complaint Fine",
        "trigger_event": "guest_complaint",
        "condition": {"severity": "high"},
        "penalty_type": "fine",
        "amount": 1000,
        "auto_approve_threshold": 500,
    },
    {
        "name": "Guest Complaint Warning",
        "trigger_event": "guest_complaint",
        "condition": {"severity": "low"},
        "penalty_type": "warning",
        "amount": 0,
        "auto_approve_threshold": 0,
    },
    {
        "name": "Damage Caused Fine",
        "trigger_event": "damage_caused",
        "condition": {},
        "penalty_type": "fine",
        "amount": 0,  # Amount determined per incident
        "auto_approve_threshold": 0,
    },
]


def run(org_id: str) -> int:
    """Seed default penalty rules. Returns count created."""
    print("  Seeding penalty rules...")
    imported = 0

    for rule in DEFAULT_RULES:
        payload = {
            "id": gen_uuid(),
            "org_id": org_id,
            **rule,
            "active": True,
        }

        resp = requests.post(
            f"{SUPABASE_URL}/rest/v1/penalty_rules",
            json=payload,
            headers=get_supabase_headers(),
        )
        if resp.status_code in (200, 201):
            imported += 1

    print(f"  {imported} penalty rules seeded")
    return imported
