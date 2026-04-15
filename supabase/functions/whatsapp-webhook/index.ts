import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { ATTENDANCE } from "../_shared/constants.ts";

// Handlers
import { handleAttendance } from "./handlers/attendance.ts";
import { handleVoiceNote } from "./handlers/voice.ts";
import { handleLocation } from "./handlers/location.ts";
import { handleCaretakerText } from "./handlers/caretaker-text.ts";
import { handleApproval } from "./handlers/approval.ts";
import { handleOwnerText } from "./handlers/owner.ts";
import { handleFounderQuery } from "./handlers/founder.ts";
import { handleUnknown } from "./handlers/unknown.ts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Check if current IST hour falls within the attendance window */
function isAttendanceWindow(): boolean {
  const now = new Date();
  const istHour = new Date(
    now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  ).getHours();
  // Allow a bit before window opens (5:45 AM) through late cutoff (10 AM)
  return istHour >= ATTENDANCE.WINDOW_START_HOUR && istHour < ATTENDANCE.LATE_CUTOFF_HOUR;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient();

  try {
    const payload = await req.json();

    // Verify webhook secret
    const secret = req.headers.get("x-webhook-secret");
    const expectedSecret = Deno.env.get("DOUBLETICK_WEBHOOK_SECRET");
    if (expectedSecret && secret !== expectedSecret) {
      return new Response("Unauthorized", { status: 401 });
    }

    // --- Handle message status updates ---
    if (payload.event === "message_status") {
      const { messageId, status } = payload;
      if (messageId) {
        await supabase
          .from("conversation_logs")
          .update({ delivery_status: status })
          .eq("doubletick_message_id", messageId);
      }
      return jsonResponse({ ok: true });
    }

    // --- Handle inbound messages ---
    const message = payload.message ?? payload;
    const phone: string = message.from ?? message.senderNumber ?? "";
    const messageType: string = message.type ?? "text";
    const messageId: string = message.id ?? message.messageId ?? "";
    const content = message.content ?? message;

    if (!phone) {
      return jsonResponse({ error: "No sender phone" }, 400);
    }

    // Dedup: skip if already processed
    if (messageId) {
      const { data: existing } = await supabase
        .from("conversation_logs")
        .select("id")
        .eq("doubletick_message_id", messageId)
        .maybeSingle();

      if (existing) {
        return jsonResponse({ ok: true, dedup: true });
      }
    }

    // Look up sender in staff table
    const { data: staffMember } = await supabase
      .from("staff")
      .select("id, role, name, city_id, preferred_language, org_id")
      .eq("phone", phone)
      .maybeSingle();

    // Also check homeowner table if not a staff member
    let senderType: "staff" | "homeowner" | "unknown" = "unknown";
    let homeownerId: string | null = null;

    if (staffMember) {
      senderType = "staff";
    } else {
      const { data: homeowner } = await supabase
        .from("homeowners")
        .select("id, org_id")
        .eq("phone", phone)
        .maybeSingle();

      if (homeowner) {
        senderType = "homeowner";
        homeownerId = homeowner.id;
      }
    }

    // Log inbound message
    await supabase.from("conversation_logs").insert({
      org_id: staffMember?.org_id ?? null,
      phone,
      direction: "inbound",
      message_type: messageType,
      content,
      doubletick_message_id: messageId,
      delivery_status: "delivered",
      staff_id: staffMember?.id ?? null,
      processed: false,
    });

    // --- Route based on (message_type, role) ---
    const role = staffMember?.role ?? (senderType === "homeowner" ? "homeowner" : "unknown");
    const staffId = staffMember?.id ?? "";
    const orgId = staffMember?.org_id ?? "";

    log.info("WEBHOOK", "Routing message", { phone, messageType, role, messageId });

    let result: { action: string };

    // Unknown sender
    if (senderType === "unknown") {
      result = await handleUnknown(phone, content);
      return jsonResponse({ ok: true, ...result });
    }

    // Homeowner
    if (senderType === "homeowner") {
      result = await handleOwnerText(phone, content, homeownerId, orgId || null);
      return jsonResponse({ ok: true, ...result });
    }

    // --- Staff message routing ---
    switch (messageType) {
      case "image": {
        // Image during attendance window from caretaker/housekeeping → attendance
        if (
          isAttendanceWindow() &&
          (role === "caretaker" || role === "housekeeping")
        ) {
          result = await handleAttendance(phone, content, staffId, orgId);
        } else {
          // Image outside attendance window — could be inspection photo, etc.
          // Mark for SCRIBE processing
          result = { action: "image_logged" };
        }
        break;
      }

      case "audio": {
        // Voice notes from any staff → voice pipeline
        result = await handleVoiceNote(
          phone,
          content,
          staffId,
          orgId,
          staffMember?.preferred_language ?? "hi",
        );
        break;
      }

      case "location": {
        result = await handleLocation(phone, content, staffId, orgId);
        break;
      }

      case "interactive": {
        // Interactive button/list responses
        if (
          role === "founder" ||
          role === "city_head" ||
          role === "regional_manager" ||
          role === "team_lead"
        ) {
          result = await handleApproval(phone, content, staffId, orgId);
        } else {
          // Caretaker list selection (from help menu, etc.)
          result = await handleCaretakerText(phone, content, staffId, orgId);
        }
        break;
      }

      case "text": {
        if (role === "founder") {
          result = await handleFounderQuery(phone, content, staffId, orgId);
        } else if (
          role === "caretaker" ||
          role === "housekeeping" ||
          role === "maintenance_tech"
        ) {
          result = await handleCaretakerText(phone, content, staffId, orgId);
        } else {
          // Managers, team leads, city heads — text queries
          // For now, acknowledge; SCRIBE will handle NL queries later
          result = { action: "staff_text_logged" };
        }
        break;
      }

      default: {
        result = { action: "unsupported_type" };
        log.warn("WEBHOOK", "Unsupported message type", { messageType, phone });
      }
    }

    // Mark message as processed
    if (messageId) {
      await supabase
        .from("conversation_logs")
        .update({ processed: true, processed_by: "webhook_router" })
        .eq("doubletick_message_id", messageId);
    }

    return jsonResponse({ ok: true, routed: { messageType, role }, ...result });
  } catch (error) {
    log.error("WEBHOOK", error);
    return jsonResponse({ error: (error as Error).message }, 500);
  }
});
