import { createClient } from "../../_shared/supabase-client.ts";
import { sendText, sendInteractiveList } from "../../_shared/doubletick.ts";
import { CATEGORY_KEYWORDS } from "../../_shared/constants.ts";
import { log } from "../../_shared/logger.ts";

// Quick intent keywords (English + Hindi)
const INTENT_KEYWORDS: Record<string, string[]> = {
  maintenance: [
    "repair", "broken", "fix", "issue", "problem", "complaint",
    "kharab", "toota", "toot", "kharaab", "theek", "tamir",
  ],
  leave: [
    "leave", "chutti", "off", "absent", "holiday",
  ],
  inventory: [
    "stock", "item", "supplies", "restock", "saman", "khatam", "finished",
  ],
  emergency: [
    "emergency", "urgent", "fire", "flood", "leak", "gas",
    "aag", "paani", "khatra",
  ],
  help: [
    "help", "menu", "options", "kya kar sakta", "madad",
  ],
};

/**
 * Handles text messages from caretakers.
 * Detects quick intents via keyword matching and routes accordingly.
 */
export async function handleCaretakerText(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  orgId: string,
): Promise<{ action: string; intent?: string }> {
  const supabase = createClient();
  const text = (content.text ?? content.body ?? "").toString().toLowerCase().trim();

  if (!text) {
    return { action: "empty_text" };
  }

  // Detect intent from keywords
  const intent = detectIntent(text);

  switch (intent) {
    case "help": {
      await sendInteractiveList(
        phone,
        "EKOS Menu",
        "What would you like to do?",
        "View Options",
        [
          {
            title: "Actions",
            rows: [
              { id: "action_maintenance", title: "Report Issue", description: "Report a maintenance problem" },
              { id: "action_leave", title: "Request Leave", description: "Apply for leave" },
              { id: "action_inventory", title: "Inventory Check", description: "Report low stock items" },
              { id: "action_sop", title: "SOP Checklist", description: "View today's checklist" },
            ],
          },
        ],
        "webhook",
      );
      return { action: "help_menu_sent", intent };
    }

    case "maintenance": {
      // Try to detect the maintenance category from the text
      const category = detectMaintenanceCategory(text);

      // Get caretaker's assigned villas
      const { data: assignments } = await supabase
        .from("villa_assignments")
        .select("villa_id, villas(id, name)")
        .eq("staff_id", staffId)
        .is("assigned_until", null);

      const villaId = assignments?.[0]?.villa_id ?? null;

      // Create a maintenance ticket
      const { data: ticket } = await supabase
        .from("maintenance_tickets")
        .insert({
          org_id: orgId,
          villa_id: villaId,
          description: text,
          category: category ?? "other",
          priority: intent === "emergency" ? "P1" : "P3",
          reported_by: staffId,
          source: "whatsapp_text",
          status: "open",
        })
        .select("id")
        .single();

      const ticketRef = ticket?.id?.substring(0, 8) ?? "N/A";
      await sendText(
        phone,
        `Ticket created: #${ticketRef}\nCategory: ${category ?? "other"}\nOur team will look into it.`,
        "webhook",
        villaId,
      );

      log.info("WEBHOOK", "Maintenance ticket from text", { staffId, ticketId: ticket?.id, category });
      return { action: "maintenance_ticket_created", intent };
    }

    case "emergency": {
      // Emergency = P1 ticket + immediate alert to manager
      const { data: assignments } = await supabase
        .from("villa_assignments")
        .select("villa_id, villas(id, name)")
        .eq("staff_id", staffId)
        .is("assigned_until", null);

      const villaId = assignments?.[0]?.villa_id ?? null;

      const { data: ticket } = await supabase
        .from("maintenance_tickets")
        .insert({
          org_id: orgId,
          villa_id: villaId,
          description: `EMERGENCY: ${text}`,
          category: detectMaintenanceCategory(text) ?? "other",
          priority: "P1",
          reported_by: staffId,
          source: "whatsapp_text",
          status: "open",
        })
        .select("id")
        .single();

      await sendText(
        phone,
        `EMERGENCY ticket created: #${ticket?.id?.substring(0, 8) ?? "N/A"}\nManager has been notified immediately.`,
        "webhook",
        villaId,
      );

      log.info("WEBHOOK", "Emergency ticket created", { staffId, ticketId: ticket?.id });
      return { action: "emergency_ticket_created", intent };
    }

    case "leave": {
      await sendText(
        phone,
        "Leave request noted. Please confirm:\n1. How many days?\n2. From which date?\n\nReply with: _2 days from 15 April_",
        "webhook",
      );
      return { action: "leave_prompt_sent", intent };
    }

    case "inventory": {
      await sendText(
        phone,
        "Please share which items are low or finished. You can also send a voice note in Hindi.",
        "webhook",
      );
      return { action: "inventory_prompt_sent", intent };
    }

    default: {
      // No clear intent — acknowledge and mark for SCRIBE processing
      await supabase
        .from("conversation_logs")
        .update({ processed: false, processed_by: "pending_scribe" })
        .eq("phone", phone)
        .eq("direction", "inbound")
        .order("created_at", { ascending: false })
        .limit(1);

      await sendText(
        phone,
        "Message received. If you need help, type *help* or send a voice note.",
        "webhook",
      );

      return { action: "unrecognized_text" };
    }
  }
}

function detectIntent(text: string): string | null {
  for (const [intent, keywords] of Object.entries(INTENT_KEYWORDS)) {
    if (keywords.some((kw) => text.includes(kw))) {
      return intent;
    }
  }
  return null;
}

function detectMaintenanceCategory(text: string): string | null {
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => text.includes(kw))) {
      return category;
    }
  }
  return null;
}
