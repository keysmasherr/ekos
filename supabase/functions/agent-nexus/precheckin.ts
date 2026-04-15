/**
 * NEXUS Pre-Checkin Task Generator.
 * Creates checklists for bookings arriving within 48 hours.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface PrecheckinResult {
  tasksCreated: number;
  notificationsSent: number;
}

/**
 * Find bookings arriving within 48 hours and create pre-checkin tasks.
 */
export async function createPrecheckinTasks(supabase: SupabaseClient): Promise<PrecheckinResult> {
  const result: PrecheckinResult = { tasksCreated: 0, notificationsSent: 0 };

  const now = new Date().toISOString();
  const fortyEightHoursLater = new Date(Date.now() + 48 * 3_600_000).toISOString();

  // Find confirmed bookings arriving within 48 hours that don't have a pre-checkin task yet
  const { data: upcomingBookings } = await supabase
    .from("bookings")
    .select(`
      id, villa_id, guest_name, guest_count, check_in, special_requests, org_id,
      villas(id, name, sop_template_id, inventory_template_id)
    `)
    .eq("status", "confirmed")
    .gte("check_in", now)
    .lte("check_in", fortyEightHoursLater);

  if (!upcomingBookings || upcomingBookings.length === 0) return result;

  for (const booking of upcomingBookings) {
    // Check if task already exists
    const { data: existingTask } = await supabase
      .from("pre_checkin_tasks")
      .select("id")
      .eq("booking_id", booking.id)
      .maybeSingle();

    if (existingTask) continue;

    const villa = booking.villas as Record<string, unknown> | null;
    const villaName = (villa?.name as string) ?? "Villa";

    // Build checklist from SOP template + inventory template + booking specifics
    const checklist = await buildPrecheckinChecklist(
      supabase,
      villa?.sop_template_id as string | undefined,
      villa?.inventory_template_id as string | undefined,
      booking,
    );

    // Get assigned caretaker
    const { data: assignment } = await supabase
      .from("villa_assignments")
      .select("staff_id, staff(phone, name, preferred_language)")
      .eq("villa_id", booking.villa_id)
      .eq("role", "primary_caretaker")
      .is("assigned_until", null)
      .maybeSingle();

    const staffId = assignment?.staff_id ?? null;
    const staff = assignment?.staff as Record<string, unknown> | null;

    // Create pre-checkin task
    await supabase
      .from("pre_checkin_tasks")
      .insert({
        org_id: booking.org_id,
        booking_id: booking.id,
        villa_id: booking.villa_id,
        assigned_to: staffId,
        checklist,
        status: "pending",
        completion_pct: 0,
      });

    result.tasksCreated++;

    // Notify caretaker via WhatsApp
    if (staff?.phone) {
      const checkInDate = new Date(booking.check_in).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

      const isHindi = (staff.preferred_language as string) === "hi";

      const taskList = checklist
        .slice(0, 8)
        .map((item: Record<string, unknown>) => `  ☐ ${item.task}`)
        .join("\n");

      const message = isHindi
        ? `🏠 Pre-checkin: ${villaName}\n\nGuest: ${booking.guest_name} (${booking.guest_count} log)\nCheck-in: ${checkInDate}\n${booking.special_requests ? `Special: ${booking.special_requests}\n` : ""}\n📋 Kaam:\n${taskList}\n${checklist.length > 8 ? `  ... +${checklist.length - 8} aur items\n` : ""}\nSab complete karo check-in se pehle!`
        : `🏠 Pre-checkin: ${villaName}\n\nGuest: ${booking.guest_name} (${booking.guest_count} guests)\nCheck-in: ${checkInDate}\n${booking.special_requests ? `Special: ${booking.special_requests}\n` : ""}\n📋 Tasks:\n${taskList}\n${checklist.length > 8 ? `  ... +${checklist.length - 8} more items\n` : ""}\nPlease complete before check-in!`;

      await sendText(
        staff.phone as string,
        message,
        "nexus",
        booking.villa_id,
      );

      result.notificationsSent++;
    }

    log.info("NEXUS", "Pre-checkin task created", {
      bookingId: booking.id,
      villaId: booking.villa_id,
      guestName: booking.guest_name,
      checklistItems: checklist.length,
    });
  }

  return result;
}

/**
 * Build a pre-checkin checklist from SOP + inventory templates + booking details.
 */
async function buildPrecheckinChecklist(
  supabase: SupabaseClient,
  sopTemplateId: string | undefined,
  inventoryTemplateId: string | undefined,
  booking: Record<string, unknown>,
): Promise<Array<Record<string, unknown>>> {
  const checklist: Array<Record<string, unknown>> = [];

  // Standard pre-checkin tasks
  checklist.push(
    { task: "Deep clean all rooms", category: "cleaning", completed: false },
    { task: "Fresh bed linen and towels", category: "linen", completed: false },
    { task: "Check all AC units working", category: "ac", completed: false },
    { task: "Check all lights and switches", category: "electrical", completed: false },
    { task: "Check hot water in all bathrooms", category: "plumbing", completed: false },
    { task: "Stock toiletries and bathroom supplies", category: "inventory", completed: false },
    { task: "Kitchen clean and stocked", category: "cleaning", completed: false },
    { task: "Pool cleaned and chemical levels checked", category: "pool", completed: false },
    { task: "Garden and exterior tidy", category: "garden", completed: false },
    { task: "WiFi and TV working", category: "appliances", completed: false },
  );

  // Add items from SOP template if available
  if (sopTemplateId) {
    const { data: template } = await supabase
      .from("sop_templates")
      .select("items")
      .eq("id", sopTemplateId)
      .maybeSingle();

    if (template?.items) {
      const sopItems = (template.items as Array<Record<string, unknown>>)
        .filter((item) => {
          // Include daily items and any marked as pre-checkin
          const freq = (item.frequency as string) ?? "daily";
          return freq === "daily" || item.pre_checkin === true;
        })
        .map((item) => ({
          task: (item.task as string) ?? (item.name as string) ?? "SOP task",
          category: "sop",
          completed: false,
          from_template: true,
        }));

      // Deduplicate by task name
      for (const sopItem of sopItems) {
        if (!checklist.some((c) => c.task === sopItem.task)) {
          checklist.push(sopItem);
        }
      }
    }
  }

  // Add inventory check from inventory template
  if (inventoryTemplateId) {
    const { data: invTemplate } = await supabase
      .from("inventory_templates")
      .select("items")
      .eq("id", inventoryTemplateId)
      .maybeSingle();

    if (invTemplate?.items) {
      checklist.push({
        task: "Verify inventory stock levels against template",
        category: "inventory",
        completed: false,
      });
    }
  }

  // Add guest-specific tasks
  const guestCount = Number(booking.guest_count ?? 1);
  if (guestCount > 6) {
    checklist.push({
      task: `Extra bedding/mattresses for ${guestCount} guests`,
      category: "linen",
      completed: false,
    });
  }

  if (booking.special_requests) {
    checklist.push({
      task: `Special request: ${String(booking.special_requests).substring(0, 100)}`,
      category: "special",
      completed: false,
    });
  }

  return checklist;
}
