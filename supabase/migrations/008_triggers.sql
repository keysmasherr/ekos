-- 008: Database Triggers

-- Auto-update updated_at on villas
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_villas_updated_at
  BEFORE UPDATE ON villas
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Auto-compute SLA deadline on ticket creation
CREATE OR REPLACE FUNCTION compute_sla_deadline()
RETURNS trigger AS $$
DECLARE
  sla_hours INT;
BEGIN
  sla_hours := CASE NEW.priority
    WHEN 'P1' THEN 2
    WHEN 'P2' THEN 12
    WHEN 'P3' THEN 48
    WHEN 'P4' THEN 168
    ELSE 48
  END;
  NEW.sla_deadline := NEW.created_at + (sla_hours || ' hours')::INTERVAL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ticket_sla_deadline
  BEFORE INSERT ON maintenance_tickets
  FOR EACH ROW
  WHEN (NEW.sla_deadline IS NULL)
  EXECUTE FUNCTION compute_sla_deadline();

-- Auto-set resolved_at when ticket moves to resolved/closed
CREATE OR REPLACE FUNCTION set_resolved_at()
RETURNS trigger AS $$
BEGIN
  IF NEW.status IN ('resolved', 'closed') AND OLD.status NOT IN ('resolved', 'closed') THEN
    NEW.resolved_at := NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ticket_resolved_at
  BEFORE UPDATE ON maintenance_tickets
  FOR EACH ROW
  EXECUTE FUNCTION set_resolved_at();

-- Invoke MAESTRO agent on ticket creation via pg_net
-- Note: pg_net must be enabled. The URL is set via app.settings or env.
-- This trigger calls the agent-maestro Edge Function.
CREATE OR REPLACE FUNCTION trigger_maestro()
RETURNS trigger AS $$
BEGIN
  -- pg_net http_post to invoke MAESTRO
  -- In production, replace placeholder URL with actual Supabase project URL
  PERFORM net.http_post(
    url := COALESCE(
      current_setting('app.supabase_functions_url', true),
      'http://localhost:54321/functions/v1'
    ) || '/agent-maestro',
    body := jsonb_build_object(
      'ticket_id', NEW.id,
      'villa_id', NEW.villa_id,
      'category', NEW.category,
      'priority', NEW.priority
    )::text,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || COALESCE(
        current_setting('app.supabase_service_key', true),
        'service-key-placeholder'
      )
    )::jsonb
  );
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Don't block ticket creation if MAESTRO invocation fails
    RAISE WARNING 'MAESTRO trigger failed: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_ticket_maestro
  AFTER INSERT ON maintenance_tickets
  FOR EACH ROW
  EXECUTE FUNCTION trigger_maestro();

-- Auto-compute SOP completion percentage
CREATE OR REPLACE FUNCTION compute_sop_completion()
RETURNS trigger AS $$
DECLARE
  total_items INT;
  completed_items INT;
BEGIN
  SELECT
    jsonb_array_length(NEW.items),
    COUNT(*)
  INTO total_items, completed_items
  FROM jsonb_array_elements(NEW.items) AS item
  WHERE (item->>'completed')::boolean = true;

  IF total_items > 0 THEN
    NEW.completion_pct := ROUND((completed_items * 100.0 / total_items), 2);
  ELSE
    NEW.completion_pct := 0;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sop_completion
  BEFORE INSERT OR UPDATE OF items ON sop_checklists
  FOR EACH ROW
  EXECUTE FUNCTION compute_sop_completion();
