import { createClient } from "../../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

const SUPABASE_URL = () => Deno.env.get("SUPABASE_URL")!;
const SUPABASE_KEY = () => Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Intent keywords for owner messages
const OWNER_INTENTS: Record<string, string[]> = {
  block: ["block", "band karo", "no booking", "dates block", "band kar do"],
  revenue: ["revenue", "earning", "income", "kamai", "kitna", "how much", "money"],
  report: ["report", "monthly", "send report", "report bhejo"],
  status: ["status", "how is", "kaisa hai", "health", "villa status", "kya chal raha"],
};

/**
 * Handles messages from homeowners.
 * Supports: block dates, revenue queries, report requests, villa status.
 */
export async function handleOwnerText(
  phone: string,
  content: Record<string, unknown>,
  ownerId: string | null,
  _orgId: string | null,
): Promise<{ action: string }> {
  const supabase = createClient();
  const text = (content.text ?? content.body ?? "").toString().trim().toLowerCase();

  log.info("WEBHOOK", "Owner message received", { phone, textLength: text.length });

  if (!ownerId) {
    // Try to look up by phone
    const { data: owner } = await supabase
      .from("homeowners")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();
    ownerId = owner?.id ?? null;
  }

  if (!ownerId) {
    await sendText(phone, "Your phone number is not registered as a homeowner. Please contact the Ekostay office.", "webhook");
    return { action: "owner_not_found" };
  }

  // Get owner's villas
  const { data: villas } = await supabase
    .from("villas")
    .select("id, name, health_score")
    .eq("homeowner_id", ownerId)
    .eq("status", "active");

  if (!villas || villas.length === 0) {
    await sendText(phone, "No active villas found for your account. Please contact the Ekostay office.", "webhook");
    return { action: "owner_no_villas" };
  }

  // Detect intent
  const intent = detectOwnerIntent(text);

  switch (intent) {
    case "block":
      return await handleBlockDates(phone, text, villas, supabase);
    case "revenue":
      return await handleRevenueQuery(phone, villas, supabase);
    case "report":
      return await handleReportRequest(phone, ownerId);
    case "status":
      return await handleStatusQuery(phone, villas, supabase);
    default:
      // Unrecognized — show menu
      await sendInteractiveButtons(
        phone,
        "Ekostay Owner Portal",
        `Welcome! You have ${villas.length} villa(s): ${villas.map((v) => v.name).join(", ")}`,
        [
          { id: "owner_status", title: "Villa Status" },
          { id: "owner_revenue", title: "Revenue" },
          { id: "owner_report", title: "Send Report" },
        ],
        "webhook",
      );
      return { action: "owner_menu_sent" };
  }
}

function detectOwnerIntent(text: string): string | null {
  for (const [intent, keywords] of Object.entries(OWNER_INTENTS)) {
    if (keywords.some((kw) => text.includes(kw))) return intent;
  }
  return null;
}

async function handleBlockDates(
  phone: string,
  text: string,
  villas: Array<{ id: string; name: string }>,
  supabase: ReturnType<typeof createClient>,
): Promise<{ action: string }> {
  // For now, acknowledge and ask for clarification
  const villaNames = villas.map((v) => v.name).join(", ");

  await sendText(
    phone,
    `To block dates, please reply in this format:\n\nBlock [Villa Name] [Start Date] to [End Date]\n\nExample: Block ${villas[0]?.name ?? "Villa"} 15 May to 20 May\n\nYour villas: ${villaNames}`,
    "webhook",
  );

  return { action: "owner_block_prompt" };
}

async function handleRevenueQuery(
  phone: string,
  villas: Array<{ id: string; name: string }>,
  supabase: ReturnType<typeof createClient>,
): Promise<{ action: string }> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const lines: string[] = ["💰 Revenue This Month:\n"];

  for (const villa of villas) {
    const { data: bookings } = await supabase
      .from("bookings")
      .select("total_amount")
      .eq("villa_id", villa.id)
      .gte("check_in", monthStart)
      .not("status", "eq", "cancelled");

    const revenue = (bookings ?? []).reduce((s, b) => s + Number(b.total_amount ?? 0), 0);
    const count = bookings?.length ?? 0;

    lines.push(`${villa.name}: ₹${revenue.toLocaleString()} (${count} bookings)`);
  }

  await sendText(phone, lines.join("\n"), "webhook");
  return { action: "owner_revenue_sent" };
}

async function handleReportRequest(phone: string, ownerId: string): Promise<{ action: string }> {
  // Call the generate-owner-report Edge Function
  try {
    await fetch(`${SUPABASE_URL()}/functions/v1/generate-owner-report`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SUPABASE_KEY()}`,
      },
      body: JSON.stringify({ owner_id: ownerId }),
    });

    await sendText(phone, "Your report is being generated and will be sent shortly.", "webhook");
  } catch {
    await sendText(phone, "Unable to generate report right now. Please try again later.", "webhook");
  }

  return { action: "owner_report_requested" };
}

async function handleStatusQuery(
  phone: string,
  villas: Array<{ id: string; name: string; health_score: number }>,
  supabase: ReturnType<typeof createClient>,
): Promise<{ action: string }> {
  const lines: string[] = ["🏠 Your Villa Status:\n"];

  for (const villa of villas) {
    const score = Math.round(Number(villa.health_score));
    const emoji = score >= 70 ? "🟢" : score >= 50 ? "🟡" : "🔴";

    // Current bookings
    const { count: activeBookings } = await supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("villa_id", villa.id)
      .in("status", ["confirmed", "checked_in"])
      .gte("check_out", new Date().toISOString());

    // Open tickets
    const { count: openTickets } = await supabase
      .from("maintenance_tickets")
      .select("id", { count: "exact", head: true })
      .eq("villa_id", villa.id)
      .in("status", ["open", "assigned", "in_progress"]);

    lines.push(`${emoji} ${villa.name}`);
    lines.push(`  Health: ${score}/100`);
    lines.push(`  Upcoming bookings: ${activeBookings ?? 0}`);
    lines.push(`  Open tickets: ${openTickets ?? 0}`);
    lines.push("");
  }

  await sendText(phone, lines.join("\n"), "webhook");
  return { action: "owner_status_sent" };
}
