import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { analyzeSeasonalDemand } from "./seasonal-analyzer.ts";
import { checkAmcDueDates } from "./amc-checker.ts";
import { predictInventoryDepletion } from "./inventory-predictor.ts";
import { generateInsights, sendWeeklyDigest } from "./insight-generator.ts";

/**
 * Agent ORACLE — Predictive Intelligence.
 *
 * Trigger: pg_cron daily at 6 AM IST (12:30 AM UTC).
 *
 * Flow:
 * 1. Analyze seasonal demand patterns
 * 2. Check AMC due dates (30-day lookahead)
 * 3. Predict inventory depletion
 * 4. Generate AI insights via Claude
 * 5. Send weekly digest on Mondays
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("ORACLE", "Agent run started");

    // 1. Seasonal demand analysis
    const seasonalData = await analyzeSeasonalDemand(supabase);

    // 2. AMC due date checks
    const amcAlerts = await checkAmcDueDates(supabase);

    // 3. Inventory depletion prediction
    const depletionAlerts = await predictInventoryDepletion(supabase);

    // 4. AI insight generation
    const insights = await generateInsights(supabase, seasonalData);

    // 5. Weekly digest (only fires on Mondays)
    const digestsSent = await sendWeeklyDigest(supabase, insights, seasonalData);

    const metadata = {
      seasonal: {
        citiesAnalyzed: seasonalData.length,
        aboveAverage: seasonalData.filter((s) => s.trend === "above_average").length,
        belowAverage: seasonalData.filter((s) => s.trend === "below_average").length,
      },
      amc: { alerts: amcAlerts.length },
      inventory: { depletionAlerts: depletionAlerts.length },
      insights: {
        total: insights.length,
        highPriority: insights.filter((i) => i.priority === "high").length,
      },
      weeklyDigest: { sent: digestsSent },
    };

    log.info("ORACLE", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "ORACLE",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: seasonalData.length,
      metadata: { ...metadata, insights, seasonalData },
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "ORACLE", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("ORACLE", error);

    await supabase.from("agent_runs").insert({
      agent_name: "ORACLE",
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
