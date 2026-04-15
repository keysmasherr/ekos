import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { scanCompliance, computeComplianceMetrics } from "./compliance-scan.ts";
import { generatePenalties } from "./penalty-generator.ts";

/**
 * Agent GUARDIAN — Compliance Scanner.
 *
 * Trigger: pg_cron daily at 11 PM IST (5:30 PM UTC).
 *
 * Flow:
 * 1. Scan all SOP checklists for the day
 * 2. Identify incomplete checklists + photo verification failures
 * 3. Generate penalties from penalty_rules
 * 4. Detect missing checklists (BRIEF failure) — flag, don't penalize
 * 5. Compute daily compliance metrics
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("GUARDIAN", "Agent run started");

    // 1. Scan compliance
    const compliance = await scanCompliance(supabase);

    // 2. Generate penalties for incomplete checklists
    const penalties = await generatePenalties(supabase, compliance.incomplete);

    // 3. Compute daily metrics
    const metrics = await computeComplianceMetrics(
      supabase,
      compliance.totalChecklists,
      compliance.incompleteCount,
    );

    // 4. Log missing checklists as anomalies (don't penalize — BRIEF may have failed)
    if (compliance.missingChecklistCount > 0) {
      log.warn("GUARDIAN", "Missing checklists detected (possible BRIEF failure)", {
        count: compliance.missingChecklistCount,
        staff: compliance.missingChecklists.map((m) => m.staffName),
      });
    }

    const metadata = {
      compliance: {
        total: compliance.totalChecklists,
        incomplete: compliance.incompleteCount,
        missingChecklists: compliance.missingChecklistCount,
      },
      penalties: {
        created: penalties.penaltiesCreated,
        autoApproved: penalties.autoApproved,
        pendingApproval: penalties.pendingApproval,
      },
      metrics,
    };

    log.info("GUARDIAN", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "GUARDIAN",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: compliance.totalChecklists,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "GUARDIAN", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("GUARDIAN", error);

    await supabase.from("agent_runs").insert({
      agent_name: "GUARDIAN",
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
