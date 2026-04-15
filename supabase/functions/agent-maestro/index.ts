import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { SLA_HOURS } from "../_shared/constants.ts";
import { sendText, sendInteractiveButtons, sendTemplate } from "../_shared/doubletick.ts";
import { findBestAssignee } from "./assignment.ts";
import { suggestVendor, notifyVendor } from "./vendor-suggest.ts";

/**
 * Agent MAESTRO — Auto-Assignment Engine.
 *
 * Trigger: Database trigger on maintenance_tickets INSERT (via pg_net).
 * Also callable directly via POST for manual re-assignment.
 *
 * Flow:
 * 1. Load ticket details
 * 2. Find best assignee (primary → backup → city pool → specialist → vendor)
 * 3. Assign ticket + set SLA deadline
 * 4. Notify assignee via WhatsApp
 * 5. If P1 → also notify manager
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    const body = await req.json();
    const { ticket_id, villa_id, category, priority } = body;

    if (!ticket_id) {
      return new Response(
        JSON.stringify({ error: "Missing ticket_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    log.info("MAESTRO", "Assignment triggered", { ticket_id, villa_id, category, priority });

    // 1. Load full ticket details
    const { data: ticket } = await supabase
      .from("maintenance_tickets")
      .select("id, org_id, villa_id, title, description, category, priority, status, reported_by, sla_deadline")
      .eq("id", ticket_id)
      .single();

    if (!ticket) {
      log.warn("MAESTRO", "Ticket not found", { ticket_id });
      return jsonResponse({ ok: false, error: "Ticket not found" });
    }

    // Skip if ticket is already assigned or not open
    if (ticket.status !== "open") {
      log.info("MAESTRO", "Ticket already assigned/processed, skipping", {
        ticket_id,
        status: ticket.status,
      });
      return jsonResponse({ ok: true, skipped: true, reason: "not_open" });
    }

    const ticketVillaId = ticket.villa_id ?? villa_id;
    const ticketCategory = ticket.category ?? category ?? "other";
    const ticketPriority = ticket.priority ?? priority ?? "P3";

    // 2. Find best assignee
    const assignment = await findBestAssignee(
      supabase,
      ticketVillaId,
      ticketCategory,
      ticketPriority,
    );

    // Get villa info for notifications
    const { data: villa } = await supabase
      .from("villas")
      .select("name, city_id")
      .eq("id", ticketVillaId)
      .maybeSingle();

    const villaName = villa?.name ?? "Unknown villa";

    // 3. Handle vendor suggestion
    if (assignment.suggestVendor) {
      const vendor = await suggestVendor(supabase, ticketCategory, villa?.city_id ?? "");

      if (vendor) {
        // Update ticket with vendor
        await supabase
          .from("maintenance_tickets")
          .update({
            vendor_id: vendor.vendorId,
            status: "assigned",
          })
          .eq("id", ticket_id);

        // Notify vendor
        await notifyVendor(
          vendor,
          ticket_id,
          villaName,
          ticketCategory,
          ticket.description ?? "",
          ticketPriority,
        );

        log.info("MAESTRO", "Vendor suggested", {
          ticket_id,
          vendorId: vendor.vendorId,
          vendorName: vendor.vendorName,
        });

        // Also notify the manager
        await notifyManagerOfAssignment(
          supabase,
          ticketVillaId,
          ticket_id,
          villaName,
          ticketCategory,
          ticketPriority,
          `Vendor: ${vendor.vendorName}`,
        );

        await logAgentRun(supabase, startTime, "success", 1, {
          ticket_id,
          assignmentType: "vendor",
          vendorId: vendor.vendorId,
        });

        return jsonResponse({
          ok: true,
          agent: "MAESTRO",
          ticket_id,
          assignment: { type: "vendor", vendorId: vendor.vendorId, vendorName: vendor.vendorName },
        });
      }

      // No vendor found either
      log.warn("MAESTRO", "No vendor available", { ticket_id, category: ticketCategory });
    }

    // 4. Assign to staff member
    if (assignment.assignedTo) {
      await supabase
        .from("maintenance_tickets")
        .update({
          assigned_to: assignment.assignedTo,
          status: "assigned",
        })
        .eq("id", ticket_id);

      // Get assignee phone for notification
      const { data: assignee } = await supabase
        .from("staff")
        .select("phone, preferred_language")
        .eq("id", assignment.assignedTo)
        .maybeSingle();

      if (assignee?.phone) {
        // Send assignment notification
        const ticketRef = ticket_id.substring(0, 8);
        await sendInteractiveButtons(
          assignee.phone,
          `Ticket #${ticketRef}`,
          `Villa: ${villaName}\nCategory: ${ticketCategory}\nPriority: ${ticketPriority}\n\n${ticket.description?.substring(0, 200) ?? "No description"}`,
          [
            { id: `accept_ticket_${ticket_id}`, title: "Accept" },
            { id: `escalate_ticket_${ticket_id}`, title: "Escalate" },
          ],
          "maestro",
          ticketVillaId,
        );
      }

      // 5. P1 tickets → also notify manager immediately
      if (ticketPriority === "P1") {
        await notifyManagerOfAssignment(
          supabase,
          ticketVillaId,
          ticket_id,
          villaName,
          ticketCategory,
          ticketPriority,
          `Assigned to: ${assignment.assignedName}`,
        );
      }

      log.info("MAESTRO", "Ticket assigned", {
        ticket_id,
        assignedTo: assignment.assignedTo,
        type: assignment.assignmentType,
      });

      await logAgentRun(supabase, startTime, "success", 1, {
        ticket_id,
        assignmentType: assignment.assignmentType,
        assignedTo: assignment.assignedTo,
      });

      return jsonResponse({
        ok: true,
        agent: "MAESTRO",
        ticket_id,
        assignment: {
          type: assignment.assignmentType,
          assignedTo: assignment.assignedTo,
          assignedName: assignment.assignedName,
        },
      });
    }

    // 6. No one available — leave as open, notify manager
    log.warn("MAESTRO", "No assignee found", { ticket_id, category: ticketCategory });

    await notifyManagerOfAssignment(
      supabase,
      ticketVillaId,
      ticket_id,
      villaName,
      ticketCategory,
      ticketPriority,
      "UNASSIGNED — no staff or vendor available",
    );

    await logAgentRun(supabase, startTime, "success", 1, {
      ticket_id,
      assignmentType: "unassigned",
      reason: "no_candidate",
    });

    return jsonResponse({
      ok: true,
      agent: "MAESTRO",
      ticket_id,
      assignment: { type: "unassigned" },
    });
  } catch (error) {
    log.error("MAESTRO", error);

    await logAgentRun(supabase, startTime, "error", 0, {
      error: (error as Error).message,
    });

    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// ── Helpers ─────────────────────────────────────────────────────────

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function notifyManagerOfAssignment(
  supabase: ReturnType<typeof createClient>,
  villaId: string,
  ticketId: string,
  villaName: string,
  category: string,
  priority: string,
  assignmentInfo: string,
): Promise<void> {
  // Find the manager for this villa
  const { data: managerAssignment } = await supabase
    .from("villa_assignments")
    .select("staff_id, staff(phone, name)")
    .eq("villa_id", villaId)
    .eq("role", "manager")
    .maybeSingle();

  const managerPhone = (managerAssignment?.staff as Record<string, unknown>)?.phone as string | undefined;

  if (!managerPhone) {
    // Fallback: find city_head
    const { data: villa } = await supabase
      .from("villas")
      .select("city_id, cities(city_head_id)")
      .eq("id", villaId)
      .maybeSingle();

    const cityHeadId = (villa?.cities as Record<string, unknown>)?.city_head_id as string | undefined;
    if (cityHeadId) {
      const { data: cityHead } = await supabase
        .from("staff")
        .select("phone")
        .eq("id", cityHeadId)
        .maybeSingle();

      if (cityHead?.phone) {
        await sendText(
          cityHead.phone,
          `🎫 Ticket #${ticketId.substring(0, 8)} [${priority}]\nVilla: ${villaName}\nCategory: ${category}\n${assignmentInfo}`,
          "maestro",
          villaId,
        );
      }
    }
    return;
  }

  await sendInteractiveButtons(
    managerPhone,
    `Ticket #${ticketId.substring(0, 8)} [${priority}]`,
    `Villa: ${villaName}\nCategory: ${category}\n${assignmentInfo}`,
    [
      { id: `approve_ticket_${ticketId}`, title: "Approve" },
      { id: `reassign_ticket_${ticketId}`, title: "Reassign" },
      { id: `info_ticket_${ticketId}`, title: "Details" },
    ],
    "maestro",
    villaId,
  );
}

async function logAgentRun(
  supabase: ReturnType<typeof createClient>,
  startTime: number,
  status: string,
  recordsProcessed: number,
  metadata: Record<string, unknown>,
) {
  await supabase.from("agent_runs").insert({
    agent_name: "MAESTRO",
    started_at: new Date(startTime).toISOString(),
    completed_at: new Date().toISOString(),
    status,
    records_processed: recordsProcessed,
    metadata,
  });
}
