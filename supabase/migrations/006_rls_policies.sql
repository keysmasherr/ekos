-- 006: Row Level Security Policies
-- Enable RLS on all tables and define access policies

-- Helper function: get current user's staff record
CREATE OR REPLACE FUNCTION auth.staff_role()
RETURNS TEXT AS $$
  SELECT role FROM public.staff WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION auth.staff_city_id()
RETURNS UUID AS $$
  SELECT city_id FROM public.staff WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION auth.staff_org_id()
RETURNS UUID AS $$
  SELECT org_id FROM public.staff WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- Enable RLS on all tables
-- ============================================================

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE homeowners ENABLE ROW LEVEL SECURITY;
ALTER TABLE villas ENABLE ROW LEVEL SECURITY;
ALTER TABLE villa_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE sop_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE sop_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE penalties ENABLE ROW LEVEL SECURITY;
ALTER TABLE penalty_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE operations_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_matrix ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE villa_health_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE pre_checkin_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE restock_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE broadcast_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE config_audit_log ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Organizations: everyone in the org can read
-- ============================================================
CREATE POLICY org_read ON organizations FOR SELECT
  USING (id = auth.staff_org_id());

-- ============================================================
-- Cities: org members can read
-- ============================================================
CREATE POLICY cities_read ON cities FOR SELECT
  USING (org_id = auth.staff_org_id());

-- ============================================================
-- Staff: founders see all, city_heads see their city, others see themselves
-- ============================================================
CREATE POLICY staff_founder_read ON staff FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY staff_cityhead_read ON staff FOR SELECT
  USING (auth.staff_role() = 'city_head' AND city_id = auth.staff_city_id());

CREATE POLICY staff_self_read ON staff FOR SELECT
  USING (id = auth.uid());

CREATE POLICY staff_manager_read ON staff FOR SELECT
  USING (
    auth.staff_role() IN ('regional_manager', 'team_lead')
    AND id IN (
      SELECT va2.staff_id FROM villa_assignments va1
      JOIN villa_assignments va2 ON va1.villa_id = va2.villa_id
      WHERE va1.staff_id = auth.uid()
    )
  );

-- ============================================================
-- Villas: scoped by assignment, city, or founder
-- ============================================================
CREATE POLICY villas_founder ON villas FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY villas_cityhead ON villas FOR SELECT
  USING (auth.staff_role() = 'city_head' AND city_id = auth.staff_city_id());

CREATE POLICY villas_assigned ON villas FOR SELECT
  USING (
    id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
  );

CREATE POLICY villas_homeowner ON villas FOR SELECT
  USING (
    homeowner_id IN (SELECT h.id FROM homeowners h WHERE h.phone = (SELECT phone FROM staff WHERE id = auth.uid()))
  );

-- ============================================================
-- Villa Assignments: same scoping as villas
-- ============================================================
CREATE POLICY va_founder ON villa_assignments FOR SELECT
  USING (auth.staff_role() = 'founder');

CREATE POLICY va_cityhead ON villa_assignments FOR SELECT
  USING (
    auth.staff_role() = 'city_head'
    AND villa_id IN (SELECT id FROM villas WHERE city_id = auth.staff_city_id())
  );

CREATE POLICY va_assigned ON villa_assignments FOR SELECT
  USING (staff_id = auth.uid() OR villa_id IN (
    SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid()
  ));

-- ============================================================
-- Bookings: scoped like villas
-- ============================================================
CREATE POLICY bookings_founder ON bookings FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY bookings_cityhead ON bookings FOR SELECT
  USING (
    auth.staff_role() = 'city_head'
    AND villa_id IN (SELECT id FROM villas WHERE city_id = auth.staff_city_id())
  );

CREATE POLICY bookings_assigned ON bookings FOR SELECT
  USING (villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid()));

-- ============================================================
-- Maintenance Tickets: same villa scoping + write for assigned
-- ============================================================
CREATE POLICY tickets_founder_read ON maintenance_tickets FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY tickets_cityhead_read ON maintenance_tickets FOR SELECT
  USING (
    auth.staff_role() = 'city_head'
    AND villa_id IN (SELECT id FROM villas WHERE city_id = auth.staff_city_id())
  );

CREATE POLICY tickets_assigned_read ON maintenance_tickets FOR SELECT
  USING (
    villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
    OR assigned_to = auth.uid()
    OR reported_by = auth.uid()
  );

CREATE POLICY tickets_insert ON maintenance_tickets FOR INSERT
  WITH CHECK (
    villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
    OR auth.staff_role() IN ('founder', 'city_head', 'regional_manager')
  );

CREATE POLICY tickets_update ON maintenance_tickets FOR UPDATE
  USING (
    assigned_to = auth.uid()
    OR auth.staff_role() IN ('founder', 'city_head', 'regional_manager')
  );

-- ============================================================
-- Attendance: staff see own, managers see their villas
-- ============================================================
CREATE POLICY attendance_self ON attendance FOR ALL
  USING (staff_id = auth.uid());

CREATE POLICY attendance_manager_read ON attendance FOR SELECT
  USING (
    auth.staff_role() IN ('founder', 'city_head', 'regional_manager', 'team_lead')
    AND villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
  );

CREATE POLICY attendance_founder_read ON attendance FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

-- ============================================================
-- Penalties: staff see own, managers see their scope
-- ============================================================
CREATE POLICY penalties_self ON penalties FOR SELECT
  USING (staff_id = auth.uid());

CREATE POLICY penalties_founder ON penalties FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY penalties_manager ON penalties FOR SELECT
  USING (
    auth.staff_role() IN ('city_head', 'regional_manager')
    AND villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
  );

-- ============================================================
-- Notifications: recipients only
-- ============================================================
CREATE POLICY notifications_own ON notifications FOR ALL
  USING (recipient_id = auth.uid());

-- ============================================================
-- Config tables: founders full access, others read-only
-- ============================================================
CREATE POLICY config_founder_all ON penalty_rules FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
CREATE POLICY config_read ON penalty_rules FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY sop_tpl_founder ON sop_templates FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
CREATE POLICY sop_tpl_read ON sop_templates FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY inv_tpl_founder ON inventory_templates FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
CREATE POLICY inv_tpl_read ON inventory_templates FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY approval_founder ON approval_matrix FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
CREATE POLICY approval_read ON approval_matrix FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY vendors_founder ON vendors FOR ALL
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
CREATE POLICY vendors_read ON vendors FOR SELECT
  USING (org_id = auth.staff_org_id());

-- ============================================================
-- SOP Checklists: same villa scoping
-- ============================================================
CREATE POLICY sop_cl_self ON sop_checklists FOR ALL
  USING (staff_id = auth.uid());

CREATE POLICY sop_cl_manager ON sop_checklists FOR SELECT
  USING (
    auth.staff_role() IN ('founder', 'city_head', 'regional_manager')
    AND villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
  );

CREATE POLICY sop_cl_founder ON sop_checklists FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

-- ============================================================
-- Conversation Logs, Agent Runs, Reviews, etc: founder/service only
-- ============================================================
CREATE POLICY convo_founder ON conversation_logs FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY agent_runs_founder ON agent_runs FOR SELECT
  USING (auth.staff_role() = 'founder');

CREATE POLICY reviews_founder ON review_analysis FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());

CREATE POLICY reviews_manager ON review_analysis FOR SELECT
  USING (
    auth.staff_role() IN ('city_head', 'regional_manager')
    AND villa_id IN (SELECT villa_id FROM villa_assignments WHERE staff_id = auth.uid())
  );

-- ============================================================
-- Remaining tables: org-scoped read
-- ============================================================
CREATE POLICY opsday_read ON operations_day FOR SELECT
  USING (org_id = auth.staff_org_id());
CREATE POLICY opsday_write ON operations_day FOR ALL
  USING (auth.staff_role() IN ('founder', 'city_head', 'regional_manager'));

CREATE POLICY health_hist_read ON villa_health_history FOR SELECT
  USING (villa_id IN (SELECT id FROM villas WHERE org_id = auth.staff_org_id()));

CREATE POLICY precheckin_read ON pre_checkin_tasks FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY leave_self ON leave_requests FOR ALL
  USING (staff_id = auth.uid());
CREATE POLICY leave_manager ON leave_requests FOR SELECT
  USING (auth.staff_role() IN ('founder', 'city_head', 'regional_manager'));

CREATE POLICY restock_read ON restock_orders FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY broadcast_read ON broadcast_groups FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY inv_audits_read ON inventory_audits FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY homeowners_read ON homeowners FOR SELECT
  USING (org_id = auth.staff_org_id());

CREATE POLICY audit_log_founder ON config_audit_log FOR SELECT
  USING (auth.staff_role() = 'founder' AND org_id = auth.staff_org_id());
