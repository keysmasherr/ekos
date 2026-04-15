import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { gatherPerformanceData, updatePerformanceScores } from "./performance-calculator.ts";
import { generateAndSendMessage, sendTopPerformerRecognition } from "./message-generator.ts";

/**
 * Agent COACH — Staff Performance & Motivation.
 *
 * Trigger: pg_cron Monday 9 AM IST (3:30 AM UTC).
 *
 * Flow:
 * 1. Gather weekly performance data from mv_staff_performance + live queries
 * 2. Compute scores and city/org leaderboards
 * 3. Generate personalized messages via Claude AI
 * 4. Send recognition to top 3 per city
 * 5. Update staff.performance_score
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("COACH", "Agent run started");

    // 1. Gather performance data
    const data = await gatherPerformanceData(supabase);

    // 2. Send personalized messages
    let messagesSent = 0;
    let messagesFailed = 0;

    for (const staff of data.staff) {
      const sent = await generateAndSendMessage(staff);
      if (sent) messagesSent++;
      else messagesFailed++;
    }

    // 3. Send top performer recognition
    const topPerformers: Array<{
      name: string;
      phone: string | null;
      rank: number;
      cityName: string | null;
      language: string;
    }> = [];

    for (const [_city, entries] of Object.entries(data.leaderboardByCity)) {
      const top3 = entries.slice(0, 3);
      for (const entry of top3) {
        const staffData = data.staff.find((s) => s.staffId === entry.staffId);
        if (staffData) {
          topPerformers.push({
            name: staffData.name,
            phone: staffData.phone,
            rank: staffData.rank,
            cityName: staffData.cityName,
            language: staffData.language,
          });
        }
      }
    }

    const recognitionsSent = await sendTopPerformerRecognition(topPerformers);

    // 4. Update performance scores in DB
    const scoresUpdated = await updatePerformanceScores(supabase, data.staff);

    const metadata = {
      staffProcessed: data.staff.length,
      messagesSent,
      messagesFailed,
      recognitionsSent,
      scoresUpdated,
      leaderboard: {
        orgTop5: data.leaderboardOrg.slice(0, 5),
        citiesWithData: Object.keys(data.leaderboardByCity).length,
      },
      tiers: {
        high: data.staff.filter((s) => s.tier === "high").length,
        average: data.staff.filter((s) => s.tier === "average").length,
        low: data.staff.filter((s) => s.tier === "low").length,
      },
    };

    log.info("COACH", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "COACH",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: data.staff.length,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "COACH", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("COACH", error);

    await supabase.from("agent_runs").insert({
      agent_name: "COACH",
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
