import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { checkSlaBreaches } from "./sla-checker.ts";
import { checkHealthDrops } from "./health-monitor.ts";
import { checkAttendanceGaps } from "./attendance-monitor.ts";
import { checkReviewClusters } from "./review-monitor.ts";

/**
 * Agent SENTINEL — SLA & Anomaly Monitor.
 *
 * Trigger: pg_cron every 15 minutes.
 *
 * Runs four checks:
 * 1. SLA breach detection + escalation chain
 * 2. Villa health drop alerts
 * 3. Attendance gap detection (acts at 9 AM and 10 AM IST)
 * 4. Negative review cluster detection
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("SENTINEL", "Agent run started");

    // Run all four checks
    const [slaResult, healthResult, attendanceResult, reviewResult] = await Promise.all([
      checkSlaBreaches(supabase),
      checkHealthDrops(supabase),
      checkAttendanceGaps(supabase),
      checkReviewClusters(supabase),
    ]);

    const totalAlerts =
      slaResult.escalatedCount +
      healthResult.dropsDetected +
      attendanceResult.remindersSent +
      attendanceResult.absentMarked +
      reviewResult.clustersDetected;

    const metadata = {
      sla: {
        breached: slaResult.breachedCount,
        escalated: slaResult.escalatedCount,
        alerts: slaResult.alerts,
      },
      health: {
        drops: healthResult.dropsDetected,
        critical: healthResult.criticalVillas,
        emergency: healthResult.emergencyVillas,
      },
      attendance: {
        reminders: attendanceResult.remindersSent,
        absent: attendanceResult.absentMarked,
        penalties: attendanceResult.penaltiesCreated,
      },
      reviews: {
        clusters: reviewResult.clustersDetected,
        alerts: reviewResult.alerts,
      },
    };

    log.info("SENTINEL", "Agent run completed", {
      totalAlerts,
      durationMs: Date.now() - startTime,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "SENTINEL",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: totalAlerts,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "SENTINEL", totalAlerts, ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("SENTINEL", error);

    await supabase.from("agent_runs").insert({
      agent_name: "SENTINEL",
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
