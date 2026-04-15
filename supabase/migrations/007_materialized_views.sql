-- 007: Materialized Views
-- Dashboard cache views refreshed by PULSE agent

-- Pulse Dashboard: pre-computed KPIs grouped by city and org
CREATE MATERIALIZED VIEW mv_pulse_dashboard AS
SELECT
  v.org_id,
  c.id AS city_id,
  c.name AS city_name,
  COUNT(DISTINCT v.id) AS total_villas,
  COUNT(DISTINCT v.id) FILTER (WHERE v.status = 'active') AS active_villas,
  COALESCE(ROUND(AVG(v.health_score), 2), 0) AS avg_health_score,
  COALESCE(COUNT(DISTINCT mt.id) FILTER (
    WHERE mt.status IN ('open', 'assigned', 'in_progress')
  ), 0) AS total_open_tickets,
  COALESCE(COUNT(DISTINCT mt.id) FILTER (
    WHERE mt.sla_breached = true AND mt.status NOT IN ('resolved', 'closed')
  ), 0) AS sla_breached_count,
  COALESCE(ROUND(AVG(
    EXTRACT(EPOCH FROM (mt.resolved_at - mt.created_at)) / 3600
  ) FILTER (WHERE mt.resolved_at IS NOT NULL AND mt.created_at > NOW() - INTERVAL '30 days'), 2), 0) AS avg_resolution_hours,
  COALESCE(ROUND(
    COUNT(DISTINCT b.id) FILTER (
      WHERE b.status IN ('confirmed', 'checked_in')
      AND b.check_in <= NOW() AND b.check_out >= NOW()
    ) * 100.0 / NULLIF(COUNT(DISTINCT v.id) FILTER (WHERE v.status = 'active'), 0)
  , 2), 0) AS occupancy_pct,
  COALESCE(SUM(b.total_amount) FILTER (
    WHERE b.status NOT IN ('cancelled', 'no_show')
    AND EXTRACT(MONTH FROM b.check_in) = EXTRACT(MONTH FROM NOW())
    AND EXTRACT(YEAR FROM b.check_in) = EXTRACT(YEAR FROM NOW())
  ), 0) AS revenue_mtd,
  COALESCE(ROUND(
    COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'present' AND a.date = CURRENT_DATE) * 100.0
    / NULLIF(COUNT(DISTINCT s_active.id), 0)
  , 2), 0) AS attendance_pct,
  COALESCE(ROUND(AVG(ra.rating) FILTER (
    WHERE ra.created_at > NOW() - INTERVAL '90 days'
  ), 2), 0) AS avg_guest_rating
FROM villas v
JOIN cities c ON v.city_id = c.id
LEFT JOIN maintenance_tickets mt ON v.id = mt.villa_id
LEFT JOIN bookings b ON v.id = b.villa_id
LEFT JOIN villa_assignments va ON v.id = va.villa_id AND va.role = 'primary_caretaker'
LEFT JOIN attendance a ON va.staff_id = a.staff_id AND a.date = CURRENT_DATE
LEFT JOIN staff s_active ON va.staff_id = s_active.id AND s_active.status = 'active'
LEFT JOIN review_analysis ra ON v.id = ra.villa_id
WHERE v.status = 'active'
GROUP BY v.org_id, c.id, c.name;

-- Unique index required for CONCURRENTLY refresh
CREATE UNIQUE INDEX idx_mv_pulse_city ON mv_pulse_dashboard(org_id, city_id);

-- Staff Performance: per-staff metrics for COACH and dashboard
CREATE MATERIALIZED VIEW mv_staff_performance AS
SELECT
  s.id AS staff_id,
  s.org_id,
  s.name,
  s.role,
  s.city_id,
  -- SOP compliance (last 30 days)
  COALESCE(ROUND(AVG(sc.completion_pct) FILTER (
    WHERE sc.date > CURRENT_DATE - 30
  ), 2), 50) AS sop_compliance_pct,
  -- Attendance (last 30 days)
  COALESCE(ROUND(
    COUNT(a.id) FILTER (WHERE a.status = 'present') * 100.0
    / NULLIF(COUNT(a.id), 0)
  , 2), 0) AS attendance_pct,
  -- Fines total (last 30 days)
  COALESCE(SUM(p.amount) FILTER (
    WHERE p.type = 'fine' AND p.status IN ('approved', 'paid')
    AND p.created_at > NOW() - INTERVAL '30 days'
  ), 0) AS total_fines,
  -- Bonuses total (last 30 days)
  COALESCE(SUM(p.amount) FILTER (
    WHERE p.type = 'bonus' AND p.status IN ('approved', 'paid')
    AND p.created_at > NOW() - INTERVAL '30 days'
  ), 0) AS total_bonuses,
  -- Ticket resolution (last 30 days)
  COALESCE(ROUND(AVG(
    EXTRACT(EPOCH FROM (mt.resolved_at - mt.created_at)) / 3600
  ) FILTER (WHERE mt.resolved_at IS NOT NULL AND mt.created_at > NOW() - INTERVAL '30 days'), 2), 0) AS avg_ticket_resolution_hours,
  -- Guest mentions
  COALESCE(COUNT(ra.id) FILTER (
    WHERE ra.sentiment = 'positive' AND ra.created_at > NOW() - INTERVAL '30 days'
    AND ra.staff_mentioned @> to_jsonb(s.name)
  ), 0) AS guest_mentions_positive,
  COALESCE(COUNT(ra.id) FILTER (
    WHERE ra.sentiment = 'negative' AND ra.created_at > NOW() - INTERVAL '30 days'
    AND ra.staff_mentioned @> to_jsonb(s.name)
  ), 0) AS guest_mentions_negative,
  -- Performance score
  s.performance_score
FROM staff s
LEFT JOIN villa_assignments va ON s.id = va.staff_id
LEFT JOIN sop_checklists sc ON s.id = sc.staff_id
LEFT JOIN attendance a ON s.id = a.staff_id AND a.date > CURRENT_DATE - 30
LEFT JOIN penalties p ON s.id = p.staff_id
LEFT JOIN maintenance_tickets mt ON s.id = mt.assigned_to
LEFT JOIN review_analysis ra ON va.villa_id = ra.villa_id
WHERE s.status = 'active'
  AND s.role IN ('caretaker', 'housekeeping', 'maintenance_tech', 'team_lead')
GROUP BY s.id, s.org_id, s.name, s.role, s.city_id, s.performance_score;

CREATE UNIQUE INDEX idx_mv_staff_perf ON mv_staff_performance(staff_id);

-- SQL functions for PULSE to call
CREATE OR REPLACE FUNCTION refresh_pulse_dashboard()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_pulse_dashboard;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION refresh_staff_performance()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_staff_performance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
