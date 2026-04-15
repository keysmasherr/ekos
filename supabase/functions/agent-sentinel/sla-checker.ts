/**
 * SENTINEL SLA Breach Detection & Escalation.
 * Checks for overdue tickets and escalates through L0→L1→L2→L3 chain.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../_shared/doubletick.ts";
import { ESCALATION_CHAIN, ALERT_DEDUP_HOURS } from "../_shared/constants.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

interface BreachedTicket {
  id: string;
  title: string | null;
  description: string | null;
  priority: string;
  category: string | null;
  sla_deadline: string;
  escalation_level: number;
  villa_id: string;
  assigned_to: string | null;
}

export interface SlaCheckResult {
  breachedCount: number;
  escalatedCount: number;
  alerts: Array<{ ticketId: string; level: number; target: string }>;
}

/**
 * Check for SLA breaches and escalate.
 */
export async function checkSlaBreaches(supabase: SupabaseClient): Promise<SlaCheckResult> {
  const result: SlaCheckResult = { breachedCount: 0, escalatedCount: 0, alerts: [] };

  // Find tickets past SLA deadline that haven't been fully escalated
  const { data: tickets } = await supabase
    .from("maintenance_tickets")
    .select("id, title, description, priority, category, sla_deadline, escalation_level, villa_id, assigned_to, sla_breached")
    .in("status", ["open", "assigned", "in_progress"])
    .lt("sla_deadline", new Date().toISOString())
    .lt("escalation_level", 3);

  if (!tickets || tickets.length === 0) return result;

  for (const ticket of tickets) {
    // Mark as breached if not already
    if (!ticket.sla_breached) {
      await supabase
        .from("maintenance_tickets")
        .update({ sla_breached: true })
        .eq("id", ticket.id);
      result.breachedCount++;
    }

    // Determine the correct escalation level based on time overdue
    const hoursOverdue = (Date.now() - new Date(ticket.sla_deadline).getTime()) / 3_600_000;
    const targetLevel = ESCALATION_CHAIN
      .filter((c) => hoursOverdue >= c.delayHours)
      .pop();

    if (!targetLevel || targetLevel.level <= ticket.escalation_level) {
      continue; // Already escalated to this level or beyond
    }

    // Check dedup — don't send same escalation alert within 4 hours
    const dedupKey = `sla_${ticket.id}_L${targetLevel.level}`;
    const isDupe = await isRecentAlert(supabase, dedupKey);
    if (isDupe) continue;

    // Escalate
    await supabase
      .from("maintenance_tickets")
      .update({ escalation_level: targetLevel.level })
      .eq("id", ticket.id);

    // Get villa and escalation target contact
    const contact = await getEscalationContact(
      supabase,
      ticket.villa_id,
      targetLevel.target,
      ticket.assigned_to,
    );

    if (contact.phone) {
      const ticketRef = ticket.id.substring(0, 8);
      const overdueTxt = hoursOverdue < 1
        ? `${Math.round(hoursOverdue * 60)} min`
        : `${Math.round(hoursOverdue)} hr`;

      await sendInteractiveButtons(
        contact.phone,
        `SLA Breach [L${targetLevel.level}]`,
        `Ticket #${ticketRef} is ${overdueTxt} overdue\nPriority: ${ticket.priority}\nCategory: ${ticket.category ?? "N/A"}\n${ticket.title ?? ticket.description?.substring(0, 80) ?? ""}`,
        [
          { id: `resolve_ticket_${ticket.id}`, title: "Mark Resolved" },
          { id: `info_ticket_${ticket.id}`, title: "Details" },
        ],
        "sentinel",
        ticket.villa_id,
      );

      result.alerts.push({
        ticketId: ticket.id,
        level: targetLevel.level,
        target: contact.name ?? targetLevel.target,
      });
      result.escalatedCount++;
    }

    log.info("SENTINEL", "SLA escalation", {
      ticketId: ticket.id,
      level: targetLevel.level,
      hoursOverdue: Math.round(hoursOverdue * 10) / 10,
    });
  }

  return result;
}

async function getEscalationContact(
  supabase: SupabaseClient,
  villaId: string,
  target: string,
  assignedTo: string | null,
): Promise<{ phone: string | null; name: string | null }> {
  if (target === "assigned" && assignedTo) {
    const { data } = await supabase
      .from("staff")
      .select("phone, name")
      .eq("id", assignedTo)
      .maybeSingle();
    return { phone: data?.phone ?? null, name: data?.name ?? null };
  }

  if (target === "manager") {
    const { data } = await supabase
      .from("villa_assignments")
      .select("staff(phone, name)")
      .eq("villa_id", villaId)
      .eq("role", "manager")
      .maybeSingle();
    const staff = data?.staff as Record<string, unknown> | null;
    return { phone: (staff?.phone as string) ?? null, name: (staff?.name as string) ?? null };
  }

  if (target === "city_head") {
    const { data: villa } = await supabase
      .from("villas")
      .select("cities(city_head_id)")
      .eq("id", villaId)
      .maybeSingle();
    const cityHeadId = (villa?.cities as Record<string, unknown>)?.city_head_id as string | undefined;
    if (cityHeadId) {
      const { data } = await supabase.from("staff").select("phone, name").eq("id", cityHeadId).maybeSingle();
      return { phone: data?.phone ?? null, name: data?.name ?? null };
    }
  }

  if (target === "founder") {
    const { data: founders } = await supabase
      .from("staff")
      .select("phone, name")
      .eq("role", "founder")
      .eq("status", "active")
      .limit(4);
    // Alert first founder found
    if (founders && founders.length > 0) {
      return { phone: founders[0].phone, name: founders[0].name };
    }
  }

  return { phone: null, name: null };
}

async function isRecentAlert(supabase: SupabaseClient, dedupKey: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - ALERT_DEDUP_HOURS * 3_600_000).toISOString();
  const { data } = await supabase
    .from("agent_runs")
    .select("id")
    .eq("agent_name", "SENTINEL")
    .gte("started_at", cutoff)
    .contains("metadata", { dedup_key: dedupKey })
    .limit(1);
  return (data?.length ?? 0) > 0;
}
