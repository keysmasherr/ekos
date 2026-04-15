/**
 * SCRIBE Post-Processing Actions.
 * Creates tickets, leave requests, supply orders based on extracted intent.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

interface ScribeResult {
  intent: string;
  category: string;
  urgency: string;
  summary_en: string;
  action_items: string[];
  villa_mentioned: string | null;
}

interface ActionContext {
  phone: string;
  staffId: string;
  orgId: string;
  villaId: string | null;
  messageId: string;
  text: string;
}

/**
 * Execute the appropriate action based on SCRIBE's analysis result.
 */
export async function executeAction(
  result: ScribeResult,
  ctx: ActionContext,
): Promise<{ action: string; entityId?: string }> {
  const supabase = createClient();

  switch (result.intent) {
    case "maintenance_report":
    case "complaint":
      return await createMaintenanceTicket(supabase, result, ctx);

    case "leave_request":
      return await createLeaveRequest(supabase, result, ctx);

    case "supply_request":
      return await createSupplyRequest(supabase, result, ctx);

    case "appreciation":
      await sendText(ctx.phone, "Thank you for the kind words! Keep up the great work.", "scribe");
      return { action: "appreciation_ack" };

    case "general":
    default:
      return { action: "logged_no_action" };
  }
}

async function createMaintenanceTicket(
  supabase: SupabaseClient,
  result: ScribeResult,
  ctx: ActionContext,
): Promise<{ action: string; entityId?: string }> {
  // Resolve villa_id — use context, or try to match mentioned villa name
  let villaId = ctx.villaId;

  if (!villaId && result.villa_mentioned) {
    const { data: villa } = await supabase
      .from("villas")
      .select("id")
      .ilike("name", `%${result.villa_mentioned}%`)
      .maybeSingle();
    villaId = villa?.id ?? null;
  }

  // If still no villa, get from staff's primary assignment
  if (!villaId) {
    const { data: assignment } = await supabase
      .from("villa_assignments")
      .select("villa_id")
      .eq("staff_id", ctx.staffId)
      .is("assigned_until", null)
      .maybeSingle();
    villaId = assignment?.villa_id ?? null;
  }

  if (!villaId) {
    await sendText(ctx.phone, "Could not determine which villa this is for. Please specify the villa name.", "scribe");
    return { action: "ticket_no_villa" };
  }

  // Map urgency to priority
  const priorityMap: Record<string, string> = {
    critical: "P1",
    high: "P2",
    medium: "P3",
    low: "P4",
  };
  const priority = priorityMap[result.urgency] ?? "P3";

  // Get villa name for confirmation
  const { data: villa } = await supabase
    .from("villas")
    .select("name")
    .eq("id", villaId)
    .maybeSingle();

  const category = result.category === "none" ? "other" : result.category;

  // Send confirmation flow before creating ticket
  await sendInteractiveButtons(
    ctx.phone,
    "Confirm Ticket",
    `I understood: *${category}* issue at *${villa?.name ?? "your villa"}*\nPriority: ${priority}\n\n"${result.summary_en || ctx.text.substring(0, 100)}"`,
    [
      { id: `confirm_ticket_${ctx.messageId}`, title: "Create Ticket" },
      { id: `edit_ticket_${ctx.messageId}`, title: "Edit Details" },
      { id: `cancel_ticket_${ctx.messageId}`, title: "Cancel" },
    ],
    "scribe",
    villaId,
  );

  // Store pending ticket data in conversation_logs for retrieval on confirm
  await supabase
    .from("conversation_logs")
    .update({
      processed_by: "scribe_pending_confirm",
      content: {
        original_text: ctx.text,
        pending_ticket: {
          villa_id: villaId,
          category,
          priority,
          description: ctx.text,
          summary: result.summary_en,
          source_message_id: ctx.messageId,
        },
      },
    })
    .eq("id", ctx.messageId);

  return { action: "ticket_pending_confirm" };
}

/**
 * Actually create the ticket (called after user confirms).
 */
export async function confirmTicketCreation(
  messageId: string,
  phone: string,
): Promise<{ action: string; ticketId?: string }> {
  const supabase = createClient();

  // Retrieve pending ticket data
  const { data: logEntry } = await supabase
    .from("conversation_logs")
    .select("content, staff_id, org_id")
    .eq("id", messageId)
    .maybeSingle();

  if (!logEntry?.content?.pending_ticket) {
    await sendText(phone, "Could not find the pending ticket. Please try again.", "scribe");
    return { action: "confirm_not_found" };
  }

  const pending = logEntry.content.pending_ticket;

  const { data: ticket } = await supabase
    .from("maintenance_tickets")
    .insert({
      org_id: logEntry.org_id,
      villa_id: pending.villa_id,
      title: pending.summary?.substring(0, 200) ?? null,
      description: pending.description,
      category: pending.category,
      priority: pending.priority,
      status: "open",
      reported_by: logEntry.staff_id,
      source: "whatsapp_voice",
      source_message_id: messageId,
    })
    .select("id")
    .single();

  const ticketRef = ticket?.id?.substring(0, 8) ?? "N/A";
  await sendText(
    phone,
    `Ticket #${ticketRef} created.\nCategory: ${pending.category}\nPriority: ${pending.priority}\n\nA team member will be assigned shortly.`,
    "scribe",
    pending.villa_id,
  );

  log.info("SCRIBE", "Ticket created from voice/text", {
    ticketId: ticket?.id,
    category: pending.category,
  });

  return { action: "ticket_created", ticketId: ticket?.id };
}

async function createLeaveRequest(
  supabase: SupabaseClient,
  result: ScribeResult,
  ctx: ActionContext,
): Promise<{ action: string; entityId?: string }> {
  // For now create a basic leave request — date parsing from NL is limited
  // The caretaker will be prompted for dates
  const { data: leave } = await supabase
    .from("leave_requests")
    .insert({
      org_id: ctx.orgId,
      staff_id: ctx.staffId,
      from_date: new Date().toISOString().split("T")[0], // Placeholder
      to_date: new Date().toISOString().split("T")[0],
      reason: result.summary_en || ctx.text,
      status: "pending",
    })
    .select("id")
    .single();

  // Notify manager
  const { data: staff } = await supabase
    .from("staff")
    .select("name, reports_to")
    .eq("id", ctx.staffId)
    .maybeSingle();

  if (staff?.reports_to) {
    const { data: manager } = await supabase
      .from("staff")
      .select("phone")
      .eq("id", staff.reports_to)
      .maybeSingle();

    if (manager?.phone) {
      await sendInteractiveButtons(
        manager.phone,
        "Leave Request",
        `${staff.name} is requesting leave.\nReason: ${result.summary_en || ctx.text.substring(0, 100)}`,
        [
          { id: `approve_leave_${leave?.id}`, title: "Approve" },
          { id: `reject_leave_${leave?.id}`, title: "Reject" },
        ],
        "scribe",
      );
    }
  }

  await sendText(
    ctx.phone,
    "Leave request submitted. Your manager will be notified.\n\nPlease reply with the dates: _2 days from 15 April_",
    "scribe",
  );

  return { action: "leave_request_created", entityId: leave?.id };
}

async function createSupplyRequest(
  supabase: SupabaseClient,
  result: ScribeResult,
  ctx: ActionContext,
): Promise<{ action: string; entityId?: string }> {
  let villaId = ctx.villaId;

  if (!villaId) {
    const { data: assignment } = await supabase
      .from("villa_assignments")
      .select("villa_id")
      .eq("staff_id", ctx.staffId)
      .is("assigned_until", null)
      .maybeSingle();
    villaId = assignment?.villa_id ?? null;
  }

  if (!villaId) {
    await sendText(ctx.phone, "Could not determine which villa. Please specify.", "scribe");
    return { action: "supply_no_villa" };
  }

  // Create restock order with items from action_items
  const items = result.action_items.map((item) => ({
    description: item,
    quantity: 1,
    status: "pending",
  }));

  const { data: order } = await supabase
    .from("restock_orders")
    .insert({
      org_id: ctx.orgId,
      villa_id: villaId,
      items,
      status: "pending",
      ordered_by: ctx.staffId,
    })
    .select("id")
    .single();

  // Notify manager
  const { data: staff } = await supabase
    .from("staff")
    .select("name, reports_to")
    .eq("id", ctx.staffId)
    .maybeSingle();

  if (staff?.reports_to) {
    const { data: manager } = await supabase
      .from("staff")
      .select("phone")
      .eq("id", staff.reports_to)
      .maybeSingle();

    if (manager?.phone) {
      await sendText(
        manager.phone,
        `Supply request from ${staff.name}:\n${result.summary_en || ctx.text.substring(0, 200)}`,
        "scribe",
        villaId,
      );
    }
  }

  await sendText(ctx.phone, "Supply request noted. Your manager has been notified.", "scribe", villaId);

  return { action: "supply_request_created", entityId: order?.id };
}
