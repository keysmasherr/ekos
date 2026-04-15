import { sendText } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

/**
 * Stub handler for founder messages.
 * Full implementation with SCRIBE agent (Step 08) for NL portfolio queries.
 *
 * Will support: "How are Goa villas doing?", "Revenue this week?", "Worst performing property?"
 */
export async function handleFounderQuery(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  _orgId: string,
): Promise<{ action: string }> {
  const text = (content.text ?? content.body ?? "").toString().trim();

  log.info("WEBHOOK", "Founder query received (stub)", { phone, staffId, textLength: text.length });

  await sendText(
    phone,
    "Query received. AI-powered responses will be available once the SCRIBE agent is activated.",
    "webhook",
  );

  return { action: "founder_stub_ack" };
}
