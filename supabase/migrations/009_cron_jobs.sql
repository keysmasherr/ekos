-- 009: pg_cron Jobs
-- All times in UTC. IST = UTC + 5:30.
-- These call Edge Functions via pg_net.
-- Note: pg_cron and pg_net must be enabled in Supabase dashboard.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Helper: base URL for edge functions (set via Supabase config or override here)
-- In production, replace with actual URL like:
-- 'https://YOUR_PROJECT.supabase.co/functions/v1'

-- SENTINEL: SLA & anomaly check every 15 minutes
SELECT cron.schedule(
  'sentinel_sla',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-sentinel',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- PULSE: Refresh materialized views every 5 minutes
SELECT cron.schedule(
  'pulse_refresh',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-pulse',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- NEXUS: Booking sync from Laravel every 30 minutes
SELECT cron.schedule(
  'nexus_sync',
  '*/30 * * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-nexus',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- ATLAS: Villa health score computation at 2 AM IST (20:30 UTC previous day)
SELECT cron.schedule(
  'atlas_health',
  '30 20 * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-atlas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- BRIEF: Daily briefing at 6 AM IST (00:30 UTC)
SELECT cron.schedule(
  'brief_daily',
  '30 0 * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-brief',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- ORACLE: Predictive intelligence at 6 AM IST (00:30 UTC)
SELECT cron.schedule(
  'oracle_daily',
  '30 0 * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-oracle',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- GUARDIAN: Compliance scan at 11 PM IST (17:30 UTC)
SELECT cron.schedule(
  'guardian_compliance',
  '30 17 * * *',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-guardian',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);

-- COACH: Weekly performance messages on Monday 9 AM IST (03:30 UTC)
SELECT cron.schedule(
  'coach_weekly',
  '30 3 * * 1',
  $$
  SELECT net.http_post(
    url := COALESCE(current_setting('app.supabase_functions_url', true), 'http://localhost:54321/functions/v1') || '/agent-coach',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || COALESCE(current_setting('app.supabase_service_key', true), '')),
    body := '{}'::jsonb
  );
  $$
);
