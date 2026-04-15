"""
Shared utilities for EKOS data migration.
Date normalization, phone normalization, fuzzy matching, CSV/Excel helpers.
"""

import re
import uuid
import csv
import json
from datetime import datetime
from pathlib import Path
from typing import Optional

# ── Date Normalization ──────────────────────────────────────────────

DATE_FORMATS = [
    "%d/%m/%Y",      # DD/MM/YYYY
    "%d/%m/%y",      # DD/MM/YY
    "%Y-%m-%d",      # YYYY-MM-DD (ISO)
    "%d-%m-%Y",      # DD-MM-YYYY
    "%d-%b-%Y",      # DD-Mon-YYYY (e.g. 15-Jan-2023)
    "%d %b %Y",      # DD Mon YYYY
    "%d-%B-%Y",      # DD-Month-YYYY
    "%m/%d/%Y",      # MM/DD/YYYY (US format, try last)
]


def normalize_date(value: str) -> Optional[str]:
    """Parse various date formats and return ISO 8601 (YYYY-MM-DD)."""
    if not value or not value.strip():
        return None
    value = value.strip()
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(value, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def normalize_datetime(value: str) -> Optional[str]:
    """Parse date+time strings into ISO 8601 with timezone."""
    if not value or not value.strip():
        return None
    value = value.strip()
    # Try parsing with time component
    for fmt in ["%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M"]:
        try:
            dt = datetime.strptime(value, fmt)
            return dt.strftime("%Y-%m-%dT%H:%M:%S+05:30")  # Assume IST
        except ValueError:
            continue
    # Fall back to date-only
    d = normalize_date(value)
    if d:
        return f"{d}T00:00:00+05:30"
    return None


# ── Phone Normalization ─────────────────────────────────────────────

def normalize_phone(phone: str) -> Optional[str]:
    """
    Normalize Indian phone numbers to +91XXXXXXXXXX format.
    Strips spaces, dashes, leading zeros, and ensures +91 prefix.
    """
    if not phone:
        return None
    # Remove all non-digit characters except leading +
    cleaned = re.sub(r"[^\d+]", "", str(phone).strip())
    # Remove leading + for processing
    if cleaned.startswith("+"):
        cleaned = cleaned[1:]
    # Remove leading zeros
    cleaned = cleaned.lstrip("0")
    # If starts with 91 and has 12 digits, it already has country code
    if cleaned.startswith("91") and len(cleaned) == 12:
        return f"+{cleaned}"
    # If 10 digits, prepend 91
    if len(cleaned) == 10:
        return f"+91{cleaned}"
    # If already 12+ digits starting with 91
    if len(cleaned) >= 12 and cleaned.startswith("91"):
        return f"+{cleaned[:12]}"
    # Return as-is with + prefix if we can't normalize
    return f"+{cleaned}" if cleaned else None


# ── Fuzzy Matching ──────────────────────────────────────────────────

def levenshtein_distance(s1: str, s2: str) -> int:
    """Compute Levenshtein distance between two strings."""
    if len(s1) < len(s2):
        return levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)
    prev_row = range(len(s2) + 1)
    for i, c1 in enumerate(s1):
        curr_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = prev_row[j + 1] + 1
            deletions = curr_row[j] + 1
            substitutions = prev_row[j] + (c1 != c2)
            curr_row.append(min(insertions, deletions, substitutions))
        prev_row = curr_row
    return prev_row[-1]


def fuzzy_match_score(s1: str, s2: str) -> float:
    """Return 0-100 similarity score between two strings."""
    s1 = s1.lower().strip()
    s2 = s2.lower().strip()
    if s1 == s2:
        return 100.0
    max_len = max(len(s1), len(s2))
    if max_len == 0:
        return 100.0
    dist = levenshtein_distance(s1, s2)
    return round((1 - dist / max_len) * 100, 2)


def find_best_match(
    name: str,
    candidates: dict[str, str],
    threshold: float = 80.0,
) -> Optional[tuple[str, str, float]]:
    """
    Find the best fuzzy match for `name` among candidates.
    candidates: {id: candidate_name}
    Returns (id, matched_name, score) or None if below threshold.
    """
    best_id = None
    best_name = None
    best_score = 0.0
    for cid, cname in candidates.items():
        score = fuzzy_match_score(name, cname)
        if score > best_score:
            best_score = score
            best_id = cid
            best_name = cname
    if best_score >= threshold:
        return (best_id, best_name, best_score)
    return None


# ── CSV/Excel Helpers ───────────────────────────────────────────────

def detect_header_row(filepath: Path, max_scan: int = 5) -> int:
    """
    Scan the first `max_scan` rows of a CSV to find the header row.
    Returns 0-based row index of the likely header.
    Heuristic: the row with the most non-empty, non-numeric cells.
    """
    rows = []
    with open(filepath, "r", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        for i, row in enumerate(reader):
            if i >= max_scan:
                break
            rows.append(row)

    best_row = 0
    best_score = 0
    for i, row in enumerate(rows):
        score = sum(
            1 for cell in row
            if cell.strip() and not cell.strip().replace(".", "").replace("-", "").isdigit()
        )
        if score > best_score:
            best_score = score
            best_row = i
    return best_row


def read_csv_with_header_detection(filepath: Path) -> list[dict]:
    """Read CSV with auto-header detection. Returns list of dicts."""
    header_row = detect_header_row(filepath)
    rows = []
    with open(filepath, "r", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        all_rows = list(reader)

    if header_row >= len(all_rows):
        return []

    headers = [h.strip().lower().replace(" ", "_") for h in all_rows[header_row]]
    for row in all_rows[header_row + 1:]:
        if not any(cell.strip() for cell in row):
            continue  # Skip empty rows
        record = {}
        for j, header in enumerate(headers):
            record[header] = row[j].strip() if j < len(row) else ""
        rows.append(record)
    return rows


def gen_uuid() -> str:
    """Generate a new UUID v4 string."""
    return str(uuid.uuid4())


# ── Identity Mapping ────────────────────────────────────────────────

class IdentityMap:
    """Bidirectional mapping between source IDs and EKOS UUIDs."""

    def __init__(self):
        self._map: dict[str, str] = {}  # source_id -> ekos_uuid

    def add(self, source_id: str, ekos_uuid: str):
        self._map[str(source_id)] = ekos_uuid

    def get(self, source_id: str) -> Optional[str]:
        return self._map.get(str(source_id))

    def save(self, filepath: Path):
        with open(filepath, "w") as f:
            json.dump(self._map, f, indent=2)

    def load(self, filepath: Path):
        if filepath.exists():
            with open(filepath, "r") as f:
                self._map = json.load(f)

    @property
    def count(self) -> int:
        return len(self._map)
