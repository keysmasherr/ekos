-- 011: Vendor Stats Auto-Update Function
-- Called after a vendor job is completed to recalculate performance metrics.

CREATE OR REPLACE FUNCTION update_vendor_stats(p_vendor_id UUID)
RETURNS void AS $$
DECLARE
  v_total_jobs INT;
  v_avg_response DECIMAL;
  v_avg_cost DECIMAL;
  v_sla_compliance DECIMAL;
BEGIN
  -- Count total completed jobs
  SELECT COUNT(*)
  INTO v_total_jobs
  FROM maintenance_tickets
  WHERE vendor_id = p_vendor_id
    AND status IN ('resolved', 'closed');

  IF v_total_jobs = 0 THEN
    RETURN;
  END IF;

  -- Average response time (hours from creation to resolution)
  SELECT COALESCE(AVG(
    EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600
  ), 0)
  INTO v_avg_response
  FROM maintenance_tickets
  WHERE vendor_id = p_vendor_id
    AND status IN ('resolved', 'closed')
    AND resolved_at IS NOT NULL;

  -- Average cost per job
  SELECT COALESCE(AVG(
    COALESCE(material_cost, 0) + COALESCE(labor_cost, 0) + COALESCE(vendor_cost, 0)
  ), 0)
  INTO v_avg_cost
  FROM maintenance_tickets
  WHERE vendor_id = p_vendor_id
    AND status IN ('resolved', 'closed');

  -- SLA compliance: % resolved within deadline
  SELECT COALESCE(
    COUNT(*) FILTER (WHERE resolved_at <= sla_deadline) * 100.0 / NULLIF(COUNT(*), 0),
    100
  )
  INTO v_sla_compliance
  FROM maintenance_tickets
  WHERE vendor_id = p_vendor_id
    AND status IN ('resolved', 'closed')
    AND sla_deadline IS NOT NULL;

  -- Update vendor record
  UPDATE vendors SET
    total_jobs = v_total_jobs,
    avg_response_hours = ROUND(v_avg_response, 2),
    avg_cost = ROUND(v_avg_cost, 2),
    sla_compliance_pct = ROUND(v_sla_compliance, 2)
  WHERE id = p_vendor_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: auto-update vendor stats when a vendor ticket is resolved
CREATE OR REPLACE FUNCTION trigger_update_vendor_stats()
RETURNS trigger AS $$
BEGIN
  IF NEW.vendor_id IS NOT NULL
    AND NEW.status IN ('resolved', 'closed')
    AND (OLD.status IS NULL OR OLD.status NOT IN ('resolved', 'closed'))
  THEN
    PERFORM update_vendor_stats(NEW.vendor_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_vendor_stats_update
  AFTER UPDATE OF status ON maintenance_tickets
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_vendor_stats();
