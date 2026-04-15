import { createClient } from "../../_shared/supabase-client.ts";
import { sendText } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

/**
 * Handles interactive button callbacks from managers (approve/reject/need_more_info).
 * Button ID format: {action}_{entity_type}_{entity_id}
 * Examples: approve_ticket_abc123, reject_penalty_def456, info_ticket_abc123
 */
export async function handleApproval(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  _orgId: string,
): Promise<{ action: string }> {
  const supabase = createClient();

  // Extract button response from interactive message
  const buttonReply = (content as Record<string, unknown>).interactive as
    | Record<string, unknown>
    | undefined;
  const buttonId =
    (buttonReply?.button_reply as Record<string, unknown>)?.id?.toString() ??
    (content as Record<string, unknown>).button_id?.toString() ??
    (content as Record<string, unknown>).id?.toString() ??
    "";

  if (!buttonId) {
    log.warn("WEBHOOK", "Approval handler: no button_id found", { content });
    return { action: "no_button_id" };
  }

  // Parse button ID: {action}_{entity_type}_{entity_id}
  const parts = buttonId.split("_");
  if (parts.length < 3) {
    log.warn("WEBHOOK", "Approval handler: invalid button_id format", { buttonId });
    await sendText(phone, "Could not process this action. Invalid format.", "webhook");
    return { action: "invalid_button_format" };
  }

  const approvalAction = parts[0]; // approve, reject, info
  const entityType = parts[1]; // ticket, penalty, leave
  const entityId = parts.slice(2).join("_"); // remaining is the UUID

  log.info("WEBHOOK", "Processing approval", { approvalAction, entityType, entityId, staffId });

  switch (entityType) {
    case "ticket":
      return await handleTicketApproval(supabase, approvalAction, entityId, staffId, phone);
    case "penalty":
      return await handlePenaltyApproval(supabase, approvalAction, entityId, staffId, phone);
    case "leave":
      return await handleLeaveApproval(supabase, approvalAction, entityId, staffId, phone);
    default:
      await sendText(phone, `Unknown approval type: ${entityType}`, "webhook");
      return { action: "unknown_entity_type" };
  }
}

async function handleTicketApproval(
  supabase: ReturnType<typeof createClient>,
  action: string,
  ticketId: string,
  staffId: string,
  phone: string,
): Promise<{ action: string }> {
  const { data: ticket } = await supabase
    .from("maintenance_tickets")
    .select("id, title, description, reported_by, villa_id, material_cost, labor_cost, vendor_cost")
    .eq("id", ticketId)
    .maybeSingle();

  if (!ticket) {
    await sendText(phone, "Ticket not found.", "webhook");
    return { action: "ticket_not_found" };
  }

  if (action === "approve") {
    await supabase
      .from("maintenance_tickets")
      .update({
        approval_status: "approved",
        approved_by: staffId,
        status: "assigned",
      })
      .eq("id", ticketId);

    await sendText(phone, `Ticket #${ticketId.substring(0, 8)} approved.`, "webhook", ticket.villa_id);

    // Notify the reporter
    if (ticket.reported_by) {
      const { data: reporter } = await supabase
        .from("staff")
        .select("phone")
        .eq("id", ticket.reported_by)
        .maybeSingle();

      if (reporter?.phone) {
        await sendText(
          reporter.phone,
          `Your ticket #${ticketId.substring(0, 8)} has been approved. Work will begin soon.`,
          "webhook",
          ticket.villa_id,
        );
      }
    }

    return { action: "ticket_approved" };
  }

  if (action === "reject") {
    await supabase
      .from("maintenance_tickets")
      .update({
        approval_status: "rejected",
        approved_by: staffId,
        status: "closed",
      })
      .eq("id", ticketId);

    await sendText(phone, `Ticket #${ticketId.substring(0, 8)} rejected.`, "webhook", ticket.villa_id);

    if (ticket.reported_by) {
      const { data: reporter } = await supabase
        .from("staff")
        .select("phone")
        .eq("id", ticket.reported_by)
        .maybeSingle();

      if (reporter?.phone) {
        await sendText(
          reporter.phone,
          `Your ticket #${ticketId.substring(0, 8)} was not approved. Contact your manager for details.`,
          "webhook",
          ticket.villa_id,
        );
      }
    }

    return { action: "ticket_rejected" };
  }

  if (action === "info") {
    await sendText(
      phone,
      `Ticket #${ticketId.substring(0, 8)}\n${ticket.description ?? "No description"}\nCost: ₹${
        (ticket.material_cost ?? 0) + (ticket.labor_cost ?? 0) + (ticket.vendor_cost ?? 0)
      }`,
      "webhook",
      ticket.villa_id,
    );
    return { action: "ticket_info_sent" };
  }

  return { action: "unknown_ticket_action" };
}

async function handlePenaltyApproval(
  supabase: ReturnType<typeof createClient>,
  action: string,
  penaltyId: string,
  staffId: string,
  phone: string,
): Promise<{ action: string }> {
  const { data: penalty } = await supabase
    .from("penalties")
    .select("id, staff_id, amount, reason, type")
    .eq("id", penaltyId)
    .maybeSingle();

  if (!penalty) {
    await sendText(phone, "Penalty not found.", "webhook");
    return { action: "penalty_not_found" };
  }

  const newStatus = action === "approve" ? "approved" : "rejected";
  await supabase
    .from("penalties")
    .update({ status: newStatus, approved_by: staffId })
    .eq("id", penaltyId);

  await sendText(
    phone,
    `Penalty #${penaltyId.substring(0, 8)} ${newStatus}. Amount: ₹${penalty.amount}`,
    "webhook",
  );

  // Notify the penalized staff member
  const { data: penalizedStaff } = await supabase
    .from("staff")
    .select("phone")
    .eq("id", penalty.staff_id)
    .maybeSingle();

  if (penalizedStaff?.phone) {
    const msg =
      action === "approve"
        ? `A penalty of ₹${penalty.amount} has been confirmed. Reason: ${penalty.reason}`
        : `A penalty of ₹${penalty.amount} has been cancelled.`;
    await sendText(penalizedStaff.phone, msg, "webhook");
  }

  return { action: `penalty_${newStatus}` };
}

async function handleLeaveApproval(
  supabase: ReturnType<typeof createClient>,
  action: string,
  _leaveId: string,
  staffId: string,
  phone: string,
): Promise<{ action: string }> {
  // Leave management is a future feature — basic handling for now
  const status = action === "approve" ? "approved" : "rejected";
  await sendText(phone, `Leave request ${status}.`, "webhook");
  log.info("WEBHOOK", "Leave approval processed", { action, staffId });
  return { action: `leave_${status}` };
}
