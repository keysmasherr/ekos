import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { matchKeywords, shouldSkipClaude } from "./keyword-matcher.ts";
import { analyzeWithClaude } from "./claude-analyzer.ts";
import { processReview } from "./review-processor.ts";
import { executeAction } from "./actions.ts";

/**
 * Agent SCRIBE — Language Intelligence Agent.
 *
 * Trigger: Called by webhook handler after receiving text or transcribed voice note.
 * Also handles guest/OTA review analysis.
 *
 * Flow:
 * 1. Keyword matching (deterministic, no AI)
 * 2. If ambiguous → Claude API fallback
 * 3. Post-processing actions (create tickets, leave requests, etc.)
 */

interface ScribeInput {
  text: string;
  source: "whatsapp_text" | "whatsapp_voice" | "guest_review" | "ota_review";
  staff_id?: string;
  villa_id?: string;
  phone: string;
  message_id: string;
  org_id?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    const input: ScribeInput = await req.json();
    const { text, source, staff_id, villa_id, phone, message_id, org_id } = input;

    if (!text || !phone) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: text, phone" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    log.info("SCRIBE", "Processing message", {
      source,
      staffId: staff_id,
      textLength: text.length,
    });

    // Route reviews to dedicated processor
    if (source === "guest_review" || source === "ota_review") {
      const reviewResult = await processReview({
        text,
        source: source === "ota_review" ? "other" : "post_checkout",
        villa_id,
        org_id: org_id ?? "",
        rating: undefined,
      });

      await logAgentRun(supabase, startTime, "success", 1, {
        source,
        reviewAnalysisId: reviewResult.analysisId,
        ticketCreated: reviewResult.ticketCreated,
      });

      return jsonResponse({
        ok: true,
        agent: "SCRIBE",
        type: "review",
        ...reviewResult,
      });
    }

    // Step 1: Keyword matching (deterministic)
    const keywordResult = matchKeywords(text);

    let finalResult;

    if (shouldSkipClaude(keywordResult)) {
      // High-confidence keyword match — skip Claude API
      finalResult = {
        intent: keywordResult.intent,
        sentiment: "neutral" as const,
        category: keywordResult.category,
        urgency: keywordResult.urgency,
        villa_mentioned: null,
        staff_mentioned: [] as string[],
        action_items: [] as string[],
        summary_en: text.substring(0, 100),
        method: "keyword",
      };

      log.info("SCRIBE", "Keyword match (no AI)", {
        intent: finalResult.intent,
        category: finalResult.category,
        hits: keywordResult.keywordHits,
      });
    } else {
      // Step 2: Claude API fallback for ambiguous text
      const claudeResult = await analyzeWithClaude(text);

      // Merge: prefer Claude for intent/sentiment, but keep keyword category if Claude says "none"
      finalResult = {
        ...claudeResult,
        category:
          claudeResult.category !== "none"
            ? claudeResult.category
            : keywordResult.category,
        method: "claude",
      };

      log.info("SCRIBE", "Claude API analysis", {
        intent: finalResult.intent,
        category: finalResult.category,
        sentiment: finalResult.sentiment,
      });
    }

    // Step 3: Post-processing actions
    const actionResult = await executeAction(
      {
        intent: finalResult.intent,
        category: finalResult.category,
        urgency: finalResult.urgency,
        summary_en: finalResult.summary_en,
        action_items: finalResult.action_items,
        villa_mentioned: finalResult.villa_mentioned,
      },
      {
        phone,
        staffId: staff_id ?? "",
        orgId: org_id ?? "",
        villaId: villa_id ?? null,
        messageId: message_id,
        text,
      },
    );

    // Update conversation log as processed
    if (message_id) {
      await supabase
        .from("conversation_logs")
        .update({
          processed: true,
          processed_by: "scribe",
          content: {
            original_text: text,
            analysis: finalResult,
          },
        })
        .eq("id", message_id);
    }

    await logAgentRun(supabase, startTime, "success", 1, {
      source,
      method: finalResult.method,
      intent: finalResult.intent,
      category: finalResult.category,
      action: actionResult.action,
    });

    return jsonResponse({
      ok: true,
      agent: "SCRIBE",
      analysis: finalResult,
      action: actionResult,
    });
  } catch (error) {
    log.error("SCRIBE", error);

    await logAgentRun(supabase, startTime, "error", 0, {
      error: (error as Error).message,
    });

    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function logAgentRun(
  supabase: ReturnType<typeof createClient>,
  startTime: number,
  status: string,
  recordsProcessed: number,
  metadata: Record<string, unknown>,
) {
  await supabase.from("agent_runs").insert({
    agent_name: "SCRIBE",
    started_at: new Date(startTime).toISOString(),
    completed_at: new Date().toISOString(),
    status,
    records_processed: recordsProcessed,
    metadata,
  });
}
