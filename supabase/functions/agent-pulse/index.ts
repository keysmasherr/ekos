import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";

/**
 * Agent PULSE — Dashboard Cache Refresher.
 *
 * Trigger: pg_cron every 5 minutes.
 *
 * Refreshes materialized views that power the dashboard:
 * - mv_pulse_dashboard: every run (5 min)
 * - mv_staff_performance: once daily after ATLAS runs (~2 AM IST / 20:30 UTC)
 *
 * Both views use CONCURRENTLY to allow reads during refresh.
 */

const SLOW_REFRESH_THRESHOLD_MS = 30_000;

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("PULSE", "Agent run started");

    // 1. Always refresh dashboard view
    const dashboardStart = Date.now();
    const { error: dashErr } = await supabase.rpc("refresh_pulse_dashboard");
    const dashboardMs = Date.now() - dashboardStart;

    if (dashErr) {
      log.error("PULSE", `Dashboard refresh failed: ${dashErr.message}`);
    }

    if (dashboardMs > SLOW_REFRESH_THRESHOLD_MS) {
      log.warn("PULSE", "Dashboard refresh slow", { durationMs: dashboardMs });
    }

    // 2. Refresh staff performance once daily
    // Schedule: after ATLAS (2 AM IST = 20:30 UTC)
    // We trigger if the current UTC hour is 20-21 (covering the 20:30 window)
    // pg_cron runs every 5 min, so this fires ~12 times in that window,
    // but CONCURRENTLY refresh is idempotent
    const utcHour = new Date().getUTCHours();
    let staffRefreshed = false;
    let staffMs = 0;

    if (utcHour >= 20 && utcHour <= 21) {
      // Check if we already refreshed today to avoid redundant work
      const today = new Date().toISOString().split("T")[0];
      const { data: recentRun } = await supabase
        .from("agent_runs")
        .select("id")
        .eq("agent_name", "PULSE")
        .gte("started_at", `${today}T00:00:00Z`)
        .contains("metadata", { staff_refreshed: true })
        .limit(1);

      if (!recentRun || recentRun.length === 0) {
        const staffStart = Date.now();
        const { error: staffErr } = await supabase.rpc("refresh_staff_performance");
        staffMs = Date.now() - staffStart;

        if (staffErr) {
          log.error("PULSE", `Staff performance refresh failed: ${staffErr.message}`);
        } else {
          staffRefreshed = true;
        }

        if (staffMs > SLOW_REFRESH_THRESHOLD_MS) {
          log.warn("PULSE", "Staff refresh slow", { durationMs: staffMs });
        }
      }
    }

    const totalMs = Date.now() - startTime;

    const metadata = {
      dashboard_refresh_ms: dashboardMs,
      dashboard_error: dashErr?.message ?? null,
      staff_refreshed: staffRefreshed,
      staff_refresh_ms: staffMs,
      total_ms: totalMs,
    };

    log.info("PULSE", "Agent run completed", metadata);

    await supabase.from("agent_runs").insert({
      agent_name: "PULSE",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: dashErr ? "error" : "success",
      records_processed: staffRefreshed ? 2 : 1,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "PULSE", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("PULSE", error);

    await supabase.from("agent_runs").insert({
      agent_name: "PULSE",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "error",
      errors: { message: (error as Error).message },
    });

    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
