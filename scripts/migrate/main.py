#!/usr/bin/env python3
"""
EKOS Data Migration Pipeline
Orchestrates all importers in dependency order.

Usage:
    python main.py                  # Run full migration
    python main.py --step 3         # Run from step 3 onwards
    python main.py --only 8         # Run only step 8
    python main.py --validate       # Run validation only
"""

import sys
import json
import time
import argparse
from pathlib import Path
from datetime import datetime

# Ensure importers can be imported
sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import OUTPUT_DIR, SUPABASE_URL
from utils import IdentityMap
from importers import (
    _01_organizations as imp_01,
    _02_cities as imp_02,
    _03_staff as imp_03,
    _04_homeowners as imp_04,
    _05_villas as imp_05,
    _06_villa_assignments as imp_06,
    _07_bookings as imp_07,
    _08_maintenance as imp_08,
    _09_sop_templates as imp_09,
    _10_inventory as imp_10,
    _11_vendors as imp_11,
    _12_penalty_rules as imp_12,
)

# Fix: importers use filenames starting with numbers so import with aliases
# Python can't import modules starting with digits directly
# We'll use importlib instead


def dynamic_import(module_name: str):
    """Dynamically import an importer module by filename."""
    import importlib.util
    module_path = Path(__file__).resolve().parent / "importers" / f"{module_name}.py"
    spec = importlib.util.spec_from_file_location(module_name, module_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def run_migration(start_step: int = 1, only_step: int | None = None):
    """Run the full migration pipeline."""
    print("=" * 60)
    print("EKOS Data Migration Pipeline")
    print(f"Target: {SUPABASE_URL}")
    print(f"Started: {datetime.now().isoformat()}")
    print("=" * 60)

    if not SUPABASE_URL:
        print("ERROR: SUPABASE_URL not set. Check .env file.")
        sys.exit(1)

    results = {}
    start_time = time.time()

    # Shared state passed between importers
    org_id = None
    city_map: dict[str, str] = {}
    staff_map = IdentityMap()
    homeowner_map = IdentityMap()
    villa_map = IdentityMap()

    def should_run(step: int) -> bool:
        if only_step is not None:
            return step == only_step
        return step >= start_step

    # Step 1: Organization
    if should_run(1):
        print("\n[Step 1/12] Organizations")
        imp = dynamic_import("01_organizations")
        org_id = imp.run()
        results["organizations"] = 1
    else:
        # Need org_id from existing data for subsequent steps
        import requests
        from config import get_supabase_headers
        resp = requests.get(
            f"{SUPABASE_URL}/rest/v1/organizations?select=id&limit=1",
            headers=get_supabase_headers(),
        )
        data = resp.json()
        org_id = data[0]["id"] if data else None

    # Step 2: Cities
    if should_run(2):
        print("\n[Step 2/12] Cities")
        imp = dynamic_import("02_cities")
        city_map = imp.run(org_id)
        results["cities"] = len(city_map)

    # Step 3: Staff
    if should_run(3):
        print("\n[Step 3/12] Staff")
        imp = dynamic_import("03_staff")
        staff_map = imp.run(org_id, city_map)
        results["staff"] = staff_map.count
        staff_map.save(OUTPUT_DIR / "staff_identity_map.json")

    # Step 4: Homeowners
    if should_run(4):
        print("\n[Step 4/12] Homeowners")
        imp = dynamic_import("04_homeowners")
        homeowner_map = imp.run(org_id)
        results["homeowners"] = homeowner_map.count
        homeowner_map.save(OUTPUT_DIR / "homeowner_identity_map.json")

    # Step 5: Villas
    if should_run(5):
        print("\n[Step 5/12] Villas")
        imp = dynamic_import("05_villas")
        villa_map = imp.run(org_id, city_map, homeowner_map)
        results["villas"] = villa_map.count
        villa_map.save(OUTPUT_DIR / "villa_identity_map.json")

    # Step 6: Villa Assignments
    if should_run(6):
        print("\n[Step 6/12] Villa Assignments")
        imp = dynamic_import("06_villa_assignments")
        count = imp.run(org_id, staff_map, villa_map)
        results["villa_assignments"] = count

    # Step 7: Bookings
    if should_run(7):
        print("\n[Step 7/12] Bookings (from Laravel API)")
        imp = dynamic_import("07_bookings")
        count = imp.run(org_id, villa_map)
        results["bookings"] = count

    # Step 8: Maintenance History
    if should_run(8):
        print("\n[Step 8/12] Maintenance History")
        imp = dynamic_import("08_maintenance")
        stats = imp.run(org_id, villa_map, staff_map)
        results["maintenance"] = stats

    # Step 9: SOP Templates
    if should_run(9):
        print("\n[Step 9/12] SOP Templates")
        imp = dynamic_import("09_sop_templates")
        count = imp.run(org_id)
        results["sop_templates"] = count

    # Step 10: Inventory Templates
    if should_run(10):
        print("\n[Step 10/12] Inventory Templates")
        imp = dynamic_import("10_inventory")
        count = imp.run(org_id)
        results["inventory_templates"] = count

    # Step 11: Vendors
    if should_run(11):
        print("\n[Step 11/12] Vendors")
        imp = dynamic_import("11_vendors")
        count = imp.run(org_id, city_map)
        results["vendors"] = count

    # Step 12: Penalty Rules
    if should_run(12):
        print("\n[Step 12/12] Penalty Rules")
        imp = dynamic_import("12_penalty_rules")
        count = imp.run(org_id)
        results["penalty_rules"] = count

    elapsed = time.time() - start_time

    # Save results
    report = {
        "completed_at": datetime.now().isoformat(),
        "duration_seconds": round(elapsed, 2),
        "results": results,
    }
    report_path = OUTPUT_DIR / "migration_report.json"
    with open(report_path, "w") as f:
        json.dump(report, f, indent=2)

    print("\n" + "=" * 60)
    print("Migration Complete")
    print(f"Duration: {elapsed:.1f}s")
    print(f"Report: {report_path}")
    for table, count in results.items():
        print(f"  {table}: {count}")
    print("=" * 60)


def main():
    parser = argparse.ArgumentParser(description="EKOS Data Migration")
    parser.add_argument("--step", type=int, help="Start from step N")
    parser.add_argument("--only", type=int, help="Run only step N")
    parser.add_argument("--validate", action="store_true", help="Run validation only")
    args = parser.parse_args()

    if args.validate:
        from validate import run_validation
        run_validation()
    else:
        run_migration(start_step=args.step or 1, only_step=args.only)


if __name__ == "__main__":
    main()
