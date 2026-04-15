import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { sendText } from "../_shared/doubletick.ts";
import { createTodayChecklists } from "./sop-creator.ts";
import { buildBriefings, composeBriefingMessage } from "./briefing-builder.ts";

/**
 * Agent BRIEF — Daily Briefing Generator.
 *
 * Trigger: pg_cron daily at 6 AM IST (12:30 AM UTC).
 *
 * Flow:
 * 1. Create today's SOP checklists from villa templates
 * 2. Build per-caretaker briefings (bookings, tickets, SOPs, inventory)
 * 3. Compose messages in Hindi or English
 * 4. Deliver via WhatsApp
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("BRIEF", "Agent run started");

    // 1. Create today's SOP checklists
    const sopResult = await createTodayChecklists(supabase);

    // 2. Build briefings for all active caretakers
    const briefings = await buildBriefings(supabase);

    // 3. Compose and send each briefing
    let sent = 0;
    let failed = 0;

    for (const briefing of briefings) {
      try {
        const message = composeBriefingMessage(briefing);

        // Determine the primary villa for logging
        const primaryVillaId = briefing.villas[0]?.villaId ?? undefined;

        const result = await sendText(
          briefing.phone,
          message,
          "brief",
          primaryVillaId,
        );

        if (result.success) {
          sent++;
        } else {
          failed++;
          log.warn("BRIEF", "Failed to send briefing", {
            staffId: briefing.staffId,
            staffName: briefing.staffName,
          });
        }
      } catch (err) {
        failed++;
        log.error("BRIEF", err, {
          action: "send_briefing",
          staffId: briefing.staffId,
        });
      }
    }

    const metadata = {
      sop: {
        checklistsCreated: sopResult.created,
        checklistsSkipped: sopResult.skipped,
      },
      briefings: {
        total: briefings.length,
        sent,
        failed,
      },
    };

    log.info("BRIEF", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "BRIEF",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: sent,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "BRIEF", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("BRIEF", error);

    await supabase.from("agent_runs").insert({
      agent_name: "BRIEF",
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
