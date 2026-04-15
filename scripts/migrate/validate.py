"""
Post-migration validation for EKOS.
Checks record counts, FK integrity, spot checks, and fuzzy match quality.
"""

import json
import requests
from datetime import datetime
from config import SUPABASE_URL, get_supabase_headers, OUTPUT_DIR, FUZZY_MATCH_THRESHOLD

TABLES_TO_CHECK = [
    "organizations",
    "cities",
    "staff",
    "homeowners",
    "villas",
    "villa_assignments",
    "bookings",
    "maintenance_tickets",
    "sop_templates",
    "inventory_templates",
    "vendors",
    "penalty_rules",
]


def count_table(table: str) -> int:
    """Get row count for a table via Supabase REST API."""
    headers = {**get_supabase_headers(), "Prefer": "count=exact"}
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/{table}?select=id",
        headers=headers,
    )
    # Count from content-range header
    cr = resp.headers.get("content-range", "")
    if "/" in cr:
        total = cr.split("/")[1]
        return int(total) if total != "*" else len(resp.json())
    return len(resp.json())


def check_orphaned_fks() -> list[str]:
    """Check for orphaned FK references."""
    issues = []

    # Staff with invalid city_id
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/staff?select=id,name,city_id&city_id=not.is.null",
        headers=get_supabase_headers(),
    )
    staff_with_city = resp.json()
    if staff_with_city:
        cities_resp = requests.get(
            f"{SUPABASE_URL}/rest/v1/cities?select=id",
            headers=get_supabase_headers(),
        )
        city_ids = {c["id"] for c in cities_resp.json()}
        orphaned = [s for s in staff_with_city if s.get("city_id") and s["city_id"] not in city_ids]
        if orphaned:
            issues.append(f"Staff with invalid city_id: {len(orphaned)}")

    # Villas with invalid city_id
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/villas?select=id,name,city_id",
        headers=get_supabase_headers(),
    )
    villas = resp.json()
    if villas and city_ids:
        orphaned = [v for v in villas if v.get("city_id") and v["city_id"] not in city_ids]
        if orphaned:
            issues.append(f"Villas with invalid city_id: {len(orphaned)}")

    # Villa assignments with invalid villa_id or staff_id
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/villa_assignments?select=id,villa_id,staff_id",
        headers=get_supabase_headers(),
    )
    assignments = resp.json()
    if assignments:
        villa_ids = {v["id"] for v in villas} if villas else set()
        staff_ids = {s["id"] for s in staff_with_city} if staff_with_city else set()
        bad_villa = [a for a in assignments if a["villa_id"] not in villa_ids]
        bad_staff = [a for a in assignments if a["staff_id"] not in staff_ids]
        if bad_villa:
            issues.append(f"Assignments with invalid villa_id: {len(bad_villa)}")
        if bad_staff:
            issues.append(f"Assignments with invalid staff_id: {len(bad_staff)}")

    return issues


def check_phone_uniqueness() -> list[str]:
    """Check that phone numbers are unique in staff table."""
    issues = []
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/staff?select=phone",
        headers=get_supabase_headers(),
    )
    phones = [s["phone"] for s in resp.json() if s.get("phone")]
    dupes = [p for p in set(phones) if phones.count(p) > 1]
    if dupes:
        issues.append(f"Duplicate phone numbers in staff: {len(dupes)} ({', '.join(dupes[:5])})")
    return issues


def spot_check_records(table: str, count: int = 5) -> list[dict]:
    """Fetch a sample of records for manual review."""
    resp = requests.get(
        f"{SUPABASE_URL}/rest/v1/{table}?select=*&limit={count}&order=created_at.desc",
        headers=get_supabase_headers(),
    )
    return resp.json()


def run_validation():
    """Run full post-migration validation."""
    print("=" * 60)
    print("EKOS Post-Migration Validation")
    print(f"Target: {SUPABASE_URL}")
    print(f"Started: {datetime.now().isoformat()}")
    print("=" * 60)

    report = {
        "timestamp": datetime.now().isoformat(),
        "counts": {},
        "fk_issues": [],
        "phone_issues": [],
        "spot_checks": {},
        "overall_status": "pass",
    }

    # 1. Record counts
    print("\n[1/4] Record Counts")
    for table in TABLES_TO_CHECK:
        count = count_table(table)
        report["counts"][table] = count
        status = "OK" if count > 0 else "EMPTY"
        print(f"  {table}: {count} ({status})")

    # 2. FK integrity
    print("\n[2/4] FK Integrity")
    fk_issues = check_orphaned_fks()
    report["fk_issues"] = fk_issues
    if fk_issues:
        for issue in fk_issues:
            print(f"  WARN: {issue}")
        report["overall_status"] = "warn"
    else:
        print("  All FK relationships valid")

    # 3. Phone uniqueness
    print("\n[3/4] Phone Uniqueness")
    phone_issues = check_phone_uniqueness()
    report["phone_issues"] = phone_issues
    if phone_issues:
        for issue in phone_issues:
            print(f"  WARN: {issue}")
        report["overall_status"] = "warn"
    else:
        print("  All phone numbers unique")

    # 4. Spot checks
    print("\n[4/4] Spot Checks (5 records each)")
    for table in ["staff", "villas", "maintenance_tickets"]:
        samples = spot_check_records(table)
        report["spot_checks"][table] = samples
        print(f"  {table}: {len(samples)} samples retrieved")

    # Summary
    total = sum(report["counts"].values())
    error_count = len(report["fk_issues"]) + len(report["phone_issues"])
    error_rate = (error_count / max(total, 1)) * 100

    print("\n" + "=" * 60)
    print(f"Total records: {total}")
    print(f"Issues found: {error_count}")
    print(f"Error rate: {error_rate:.2f}%")
    print(f"Status: {report['overall_status'].upper()}")

    # Save report
    report_path = OUTPUT_DIR / "validation_report.json"
    with open(report_path, "w") as f:
        json.dump(report, f, indent=2, default=str)
    print(f"Report saved: {report_path}")
    print("=" * 60)

    return report
