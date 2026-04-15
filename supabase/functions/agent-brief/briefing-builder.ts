/**
 * BRIEF Briefing Message Builder.
 * Composes a personalized daily briefing for each caretaker,
 * covering bookings, tickets, SOPs, and inventory alerts.
 * Supports Hindi and English, and multi-villa caretakers.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

interface VillaBriefing {
  villaName: string;
  villaId: string;
  checkIns: Array<{ guestName: string; guestCount: number; time: string }>;
  checkOuts: Array<{ guestName: string; time: string }>;
  pendingTickets: Array<{ title: string; priority: string; deadline: string }>;
  sopItems: string[];
  lowStockItems: Array<{ item: string; current: number; required: number }>;
}

interface CaretakerBriefing {
  staffId: string;
  staffName: string;
  phone: string;
  language: string;
  villas: VillaBriefing[];
}

/**
 * Build briefings for all active caretakers.
 */
export async function buildBriefings(supabase: SupabaseClient): Promise<CaretakerBriefing[]> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const briefings: CaretakerBriefing[] = [];

  // Get all active caretakers with their assignments
  const { data: caretakers } = await supabase
    .from("staff")
    .select("id, name, phone, preferred_language")
    .in("role", ["caretaker", "housekeeping"])
    .eq("status", "active");

  if (!caretakers) return briefings;

  for (const ct of caretakers) {
    if (!ct.phone) continue;

    // Get assigned villas
    const { data: assignments } = await supabase
      .from("villa_assignments")
      .select("villa_id, villas(id, name)")
      .eq("staff_id", ct.id)
      .is("assigned_until", null);

    if (!assignments || assignments.length === 0) continue;

    const villaBriefings: VillaBriefing[] = [];

    for (const a of assignments) {
      const villa = a.villas as Record<string, unknown> | null;
      const villaName = (villa?.name as string) ?? "Villa";
      const villaId = a.villa_id;

      // 1. Today's bookings (check-ins and check-outs)
      const { data: bookings } = await supabase
        .from("bookings")
        .select("guest_name, guest_count, check_in, check_out, status")
        .eq("villa_id", villaId)
        .in("status", ["confirmed", "checked_in"])
        .or(`check_in.gte.${today}T00:00:00,check_out.lte.${today}T23:59:59`);

      const checkIns: VillaBriefing["checkIns"] = [];
      const checkOuts: VillaBriefing["checkOuts"] = [];

      for (const b of bookings ?? []) {
        const checkInDate = b.check_in?.split("T")[0];
        const checkOutDate = b.check_out?.split("T")[0];
        const checkInTime = formatTime(b.check_in);
        const checkOutTime = formatTime(b.check_out);

        if (checkInDate === today) {
          checkIns.push({
            guestName: b.guest_name ?? "Guest",
            guestCount: b.guest_count ?? 1,
            time: checkInTime,
          });
        }
        if (checkOutDate === today) {
          checkOuts.push({
            guestName: b.guest_name ?? "Guest",
            time: checkOutTime,
          });
        }
      }

      // 2. Pending maintenance tickets
      const { data: tickets } = await supabase
        .from("maintenance_tickets")
        .select("title, description, priority, sla_deadline")
        .eq("assigned_to", ct.id)
        .eq("villa_id", villaId)
        .in("status", ["open", "assigned", "in_progress"])
        .order("priority", { ascending: true })
        .order("sla_deadline", { ascending: true })
        .limit(5);

      const pendingTickets = (tickets ?? []).map((t) => ({
        title: t.title ?? t.description?.substring(0, 50) ?? "Ticket",
        priority: t.priority,
        deadline: formatTime(t.sla_deadline),
      }));

      // 3. SOP items for today
      const { data: sopChecklist } = await supabase
        .from("sop_checklists")
        .select("items")
        .eq("staff_id", ct.id)
        .eq("villa_id", villaId)
        .eq("date", today)
        .maybeSingle();

      const sopItems = ((sopChecklist?.items as Array<Record<string, unknown>>) ?? [])
        .filter((item) => !item.completed)
        .map((item) => (item.task as string) ?? (item.name as string) ?? "Task")
        .slice(0, 8);

      // 4. Inventory alerts (latest audit for low stock items)
      const { data: latestAudit } = await supabase
        .from("inventory_audits")
        .select("items")
        .eq("villa_id", villaId)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();

      const lowStockItems: VillaBriefing["lowStockItems"] = [];
      if (latestAudit?.items) {
        for (const item of latestAudit.items as Array<Record<string, unknown>>) {
          const current = Number(item.actual_qty ?? item.current ?? 0);
          const required = Number(item.min_qty ?? item.min_threshold ?? item.required ?? 0);
          if (required > 0 && current < required) {
            lowStockItems.push({
              item: (item.item as string) ?? (item.name as string) ?? "Item",
              current,
              required,
            });
          }
        }
      }

      villaBriefings.push({
        villaName,
        villaId,
        checkIns,
        checkOuts,
        pendingTickets,
        sopItems,
        lowStockItems,
      });
    }

    briefings.push({
      staffId: ct.id,
      staffName: ct.name,
      phone: ct.phone,
      language: ct.preferred_language ?? "hi",
      villas: villaBriefings,
    });
  }

  return briefings;
}

/**
 * Compose the briefing message text.
 */
export function composeBriefingMessage(briefing: CaretakerBriefing): string {
  const isHindi = briefing.language === "hi";

  const lines: string[] = [];

  // Greeting
  lines.push(
    isHindi
      ? `Suprabhat ${briefing.staffName}! 🌅`
      : `Good morning ${briefing.staffName}!`,
  );
  lines.push("");

  let hasContent = false;

  for (const villa of briefing.villas) {
    // Villa header (only if multi-villa)
    if (briefing.villas.length > 1) {
      lines.push(`📍 ${villa.villaName}`);
      lines.push("");
    }

    // Bookings
    if (villa.checkIns.length > 0 || villa.checkOuts.length > 0) {
      hasContent = true;
      lines.push(isHindi ? "🏠 Aaj ke booking:" : "🏠 Today's bookings:");
      for (const ci of villa.checkIns) {
        lines.push(
          isHindi
            ? `  - ${ci.guestName} aa rahe hain ${ci.time} (${ci.guestCount} log)`
            : `  - ${ci.guestName} arriving ${ci.time} (${ci.guestCount} guests)`,
        );
      }
      for (const co of villa.checkOuts) {
        lines.push(
          isHindi
            ? `  - ${co.guestName} checkout ${co.time}`
            : `  - ${co.guestName} checkout ${co.time}`,
        );
      }
      lines.push("");
    }

    // Pending tickets
    if (villa.pendingTickets.length > 0) {
      hasContent = true;
      lines.push(isHindi ? "🔧 Pending kaam:" : "🔧 Pending tasks:");
      for (const t of villa.pendingTickets) {
        lines.push(`  - ${t.title} (${t.priority}) - ${isHindi ? "deadline" : "due"} ${t.deadline}`);
      }
      lines.push("");
    }

    // SOP items
    if (villa.sopItems.length > 0) {
      hasContent = true;
      lines.push(isHindi ? "📋 Aaj ke SOP:" : "📋 SOPs due today:");
      for (const item of villa.sopItems) {
        lines.push(`  - ${item}`);
      }
      lines.push("");
    }

    // Low stock
    if (villa.lowStockItems.length > 0) {
      hasContent = true;
      lines.push(isHindi ? "📦 Kam stock:" : "📦 Low stock alerts:");
      for (const item of villa.lowStockItems) {
        lines.push(`  - ${item.item} (${item.current}/${item.required})`);
      }
      lines.push("");
    }
  }

  if (!hasContent) {
    lines.push(isHindi ? "Aaj sab theek hai! Koi pending kaam nahi hai." : "All clear today! No pending tasks.");
    lines.push("");
  }

  // Footer
  lines.push(
    isHindi
      ? "Koi issue ho toh voice note bhejo! 🎙️"
      : "Send a voice note to report any issues! 🎙️",
  );

  return lines.join("\n");
}

function formatTime(isoDate: string | null): string {
  if (!isoDate) return "TBD";
  try {
    const d = new Date(isoDate);
    return d.toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "TBD";
  }
}
