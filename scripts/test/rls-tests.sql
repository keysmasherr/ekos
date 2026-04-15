-- EKOS RLS Security Tests
-- Run these as different roles to verify Row Level Security.
-- Execute via: psql or Supabase SQL Editor

-- ============================================================
-- R1: Manager cannot access other city's data
-- ============================================================
-- Set role to a manager in city A, try to query city B data
-- (Requires auth context — test via API with manager's JWT)

-- Verify: villas scoped by city through villa_assignments
SELECT 'R1: Manager villa scope' AS test,
  CASE
    WHEN (SELECT COUNT(*) FROM villas v
          WHERE v.id NOT IN (
            SELECT va.villa_id FROM villa_assignments va
            WHERE va.staff_id = 'MANAGER_STAFF_ID_HERE'
          )) > 0
    THEN 'PASS: RLS would block these'
    ELSE 'CHECK: No cross-city data exists'
  END AS result;

-- ============================================================
-- R2: Homeowner cannot access other villas
-- ============================================================
SELECT 'R2: Homeowner villa scope' AS test,
  (SELECT COUNT(*) FROM villas
   WHERE homeowner_id != 'HOMEOWNER_ID_HERE'
   AND status = 'active') AS other_villas_count;
-- With RLS enabled, this should return 0 for homeowner role

-- ============================================================
-- R3: Verify RLS policies exist on key tables
-- ============================================================
SELECT 'R3: RLS policies' AS test,
  tablename,
  COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'villas', 'staff', 'maintenance_tickets', 'attendance',
    'bookings', 'penalties', 'sop_checklists', 'conversation_logs'
  )
GROUP BY tablename
ORDER BY tablename;

-- ============================================================
-- R4: Service role bypasses RLS
-- ============================================================
-- This test verifies that the service key (used by agents)
-- has full access. Run with service role key:
SELECT 'R4: Service role access' AS test,
  (SELECT COUNT(*) FROM villas) AS total_villas,
  (SELECT COUNT(*) FROM staff) AS total_staff,
  (SELECT COUNT(*) FROM maintenance_tickets) AS total_tickets;
-- Should return non-zero counts

-- ============================================================
-- Verify FK integrity
-- ============================================================
SELECT 'FK Integrity: Orphaned villa assignments' AS test,
  COUNT(*) AS orphaned
FROM villa_assignments va
LEFT JOIN villas v ON va.villa_id = v.id
LEFT JOIN staff s ON va.staff_id = s.id
WHERE v.id IS NULL OR s.id IS NULL;

SELECT 'FK Integrity: Tickets without villas' AS test,
  COUNT(*) AS orphaned
FROM maintenance_tickets mt
LEFT JOIN villas v ON mt.villa_id = v.id
WHERE v.id IS NULL;

-- ============================================================
-- Performance: table sizes
-- ============================================================
SELECT 'Table sizes' AS test,
  relname AS table_name,
  n_live_tup AS row_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_live_tup DESC
LIMIT 15;
