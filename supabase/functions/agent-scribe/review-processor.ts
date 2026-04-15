/**
 * SCRIBE Review Processor — handles guest and OTA reviews.
 * Analyzes sentiment, extracts categories, auto-creates tickets for negative reviews,
 * and drafts responses for manager approval.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";
import { analyzeWithClaude, draftReviewResponse } from "./claude-analyzer.ts";

interface ReviewInput {
  text: string;
  source: "post_checkout" | "airbnb" | "booking" | "mmt" | "google" | "whatsapp" | "other";
  villa_id?: string;
  org_id: string;
  rating?: number;
}

export async function processReview(input: ReviewInput): Promise<{
  analysisId: string | null;
  ticketCreated: boolean;
}> {
  const supabase = createClient();
  let ticketCreated = false;

  // Analyze review with Claude
  const analysis = await analyzeWithClaude(input.text);

  // Get villa name for context
  let villaName = "your villa";
  if (input.villa_id) {
    const { data: villa } = await supabase
      .from("villas")
      .select("name")
      .eq("id", input.villa_id)
      .maybeSingle();
    villaName = villa?.name ?? villaName;
  }

  // Draft response
  const draftedResponse = await draftReviewResponse(
    input.text,
    analysis.sentiment,
    villaName,
  );

  // Store review analysis
  const { data: reviewRecord } = await supabase
    .from("review_analysis")
    .insert({
      org_id: input.org_id,
      villa_id: input.villa_id ?? null,
      source: input.source,
      original_text: input.text,
      rating: input.rating ?? null,
      sentiment: analysis.sentiment,
      categories: analysis.action_items.length > 0
        ? [analysis.category]
        : [],
      staff_mentioned: analysis.staff_mentioned,
      action_items: analysis.action_items,
      drafted_response: draftedResponse || null,
      response_approved: false,
    })
    .select("id")
    .single();

  // If negative sentiment + maintenance category → auto-create ticket
  if (
    analysis.sentiment === "negative" &&
    analysis.category !== "none" &&
    input.villa_id
  ) {
    const urgency = analysis.urgency === "critical" ? "P1" : "P2";

    await supabase
      .from("maintenance_tickets")
      .insert({
        org_id: input.org_id,
        villa_id: input.villa_id,
        title: `Guest review: ${analysis.summary_en}`.substring(0, 200),
        description: `Auto-created from ${input.source} review.\n\nOriginal: "${input.text}"\n\nSummary: ${analysis.summary_en}`,
        category: analysis.category,
        priority: urgency,
        status: "open",
        source: "guest_feedback",
      });
    ticketCreated = true;

    log.info("SCRIBE", "Auto-created ticket from negative review", {
      source: input.source,
      villaId: input.villa_id,
      category: analysis.category,
    });
  }

  // Send drafted response to manager for approval via WhatsApp
  if (draftedResponse && input.villa_id) {
    const { data: managerAssignment } = await supabase
      .from("villa_assignments")
      .select("staff_id, staff(phone)")
      .eq("villa_id", input.villa_id)
      .eq("role", "manager")
      .maybeSingle();

    const managerPhone = (managerAssignment?.staff as Record<string, unknown>)?.phone as string | undefined;

    if (managerPhone) {
      await sendText(
        managerPhone,
        `New ${input.source} review for ${villaName}:\n\n"${input.text.substring(0, 200)}"\n\nSentiment: ${analysis.sentiment}\n\nDrafted response:\n"${draftedResponse}"`,
        "scribe",
        input.villa_id,
      );

      if (reviewRecord?.id) {
        await sendInteractiveButtons(
          managerPhone,
          "Review Response",
          "Approve this drafted response?",
          [
            { id: `approve_review_${reviewRecord.id}`, title: "Approve" },
            { id: `reject_review_${reviewRecord.id}`, title: "Edit" },
          ],
          "scribe",
          input.villa_id,
        );
      }
    }
  }

  return {
    analysisId: reviewRecord?.id ?? null,
    ticketCreated,
  };
}
