/**
 * BRIEF SOP Checklist Creator.
 * Generates today's SOP checklists from villa templates.
 * Respects frequency: daily always, weekly on correct day, monthly on correct date.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface SopCreationResult {
  created: number;
  skipped: number;
}

/**
 * Create SOP checklists for all active villa assignments for today.
 */
export async function createTodayChecklists(supabase: SupabaseClient): Promise<SopCreationResult> {
  const result: SopCreationResult = { created: 0, skipped: 0 };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const dayOfWeek = now.getDay(); // 0=Sun, 1=Mon...
  const dayOfMonth = now.getDate();

  // Get all active primary caretaker assignments with villa SOP templates
  const { data: assignments } = await supabase
    .from("villa_assignments")
    .select(`
      staff_id, villa_id,
      staff(org_id, status),
      villas(sop_template_id)
    `)
    .eq("role", "primary_caretaker")
    .is("assigned_until", null);

  if (!assignments) return result;

  for (const a of assignments) {
    const staff = a.staff as Record<string, unknown> | null;
    const villa = a.villas as Record<string, unknown> | null;

    if (staff?.status !== "active") continue;
    if (!villa?.sop_template_id) {
      result.skipped++;
      continue;
    }

    // Check if checklist already exists for today
    const { data: existing } = await supabase
      .from("sop_checklists")
      .select("id")
      .eq("staff_id", a.staff_id)
      .eq("villa_id", a.villa_id)
      .eq("date", today)
      .maybeSingle();

    if (existing) {
      result.skipped++;
      continue;
    }

    // Fetch the SOP template
    const { data: template } = await supabase
      .from("sop_templates")
      .select("id, frequency, items")
      .eq("id", villa.sop_template_id)
      .eq("active", true)
      .maybeSingle();

    if (!template) {
      result.skipped++;
      continue;
    }

    // Filter items by frequency
    const templateItems = (template.items as Array<Record<string, unknown>>) ?? [];
    const todayItems = filterItemsByFrequency(templateItems, dayOfWeek, dayOfMonth);

    if (todayItems.length === 0) {
      result.skipped++;
      continue;
    }

    // Initialize all items as incomplete
    const checklistItems = todayItems.map((item) => ({
      ...item,
      completed: false,
      completed_at: null,
      photo_url: null,
    }));

    // Create the checklist
    await supabase.from("sop_checklists").insert({
      org_id: staff.org_id as string,
      villa_id: a.villa_id,
      staff_id: a.staff_id,
      template_id: template.id,
      date: today,
      frequency: template.frequency,
      items: checklistItems,
      completion_pct: 0,
    });

    result.created++;
  }

  log.info("BRIEF", "SOP checklists created", result);
  return result;
}

/**
 * Filter template items based on their frequency and today's date.
 * Daily items always included. Weekly items on their designated day. Monthly on their date.
 */
function filterItemsByFrequency(
  items: Array<Record<string, unknown>>,
  dayOfWeek: number,
  dayOfMonth: number,
): Array<Record<string, unknown>> {
  return items.filter((item) => {
    const freq = (item.frequency as string) ?? "daily";

    if (freq === "daily") return true;

    if (freq === "weekly") {
      // Default to Monday (1) if no specific day set
      const scheduledDay = (item.day_of_week as number) ?? 1;
      return dayOfWeek === scheduledDay;
    }

    if (freq === "monthly") {
      // Default to 1st of month if no specific date set
      const scheduledDate = (item.day_of_month as number) ?? 1;
      return dayOfMonth === scheduledDate;
    }

    // No frequency specified — include (treat as daily)
    return true;
  });
}
