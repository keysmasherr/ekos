import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { computeAllHealthScores } from "./health-calculator.ts";

/**
 * Agent ATLAS — Villa Health Engine.
 *
 * Trigger: pg_cron daily at 2 AM IST (8:30 PM UTC previous day).
 *
 * Computes health scores for every active villa using a weighted
 * 5-component formula. Stores history for trend analysis. Alerts
 * on critically low scores.
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("ATLAS", "Agent run started");

    const result = await computeAllHealthScores(supabase);

    // Compute aggregate stats
    const scores = result.scores.map((s) => s.score);
    const avgScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;
    const minScore = scores.length > 0 ? Math.min(...scores) : 0;
    const maxScore = scores.length > 0 ? Math.max(...scores) : 0;

    const metadata = {
      villasProcessed: result.villasProcessed,
      avgScore,
      minScore,
      maxScore,
      warnings: result.warnings,
      critical: result.critical,
      emergency: result.emergency,
    };

    log.info("ATLAS", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "ATLAS",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: result.villasProcessed,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "ATLAS", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("ATLAS", error);

    await supabase.from("agent_runs").insert({
      agent_name: "ATLAS",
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
