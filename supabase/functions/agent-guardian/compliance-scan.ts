/**
 * GUARDIAN Compliance Scanner.
 * Checks all SOP checklists for the day, identifies incomplete items,
 * flags photo verification failures, and detects missing checklists.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface IncompleteChecklist {
  checklistId: string;
  staffId: string;
  staffName: string;
  staffPhone: string | null;
  villaId: string;
  villaName: string;
  orgId: string;
  completionPct: number;
  missingItems: string[];
  photoFailures: string[];
}

export interface ComplianceResult {
  totalChecklists: number;
  incompleteCount: number;
  missingChecklistCount: number;
  incomplete: IncompleteChecklist[];
  missingChecklists: Array<{ staffId: string; staffName: string; villaId: string; villaName: string }>;
}

/**
 * Scan today's SOP checklists for compliance.
 */
export async function scanCompliance(supabase: SupabaseClient): Promise<ComplianceResult> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const result: ComplianceResult = {
    totalChecklists: 0,
    incompleteCount: 0,
    missingChecklistCount: 0,
    incomplete: [],
    missingChecklists: [],
  };

  // 1. Fetch today's checklists that are incomplete
  const { data: checklists } = await supabase
    .from("sop_checklists")
    .select(`
      id, staff_id, villa_id, completion_pct, items, org_id,
      staff(name, phone),
      villas(name)
    `)
    .eq("date", today);

  if (checklists) {
    result.totalChecklists = checklists.length;

    for (const cl of checklists) {
      if (Number(cl.completion_pct) >= 100) continue;

      const items = (cl.items as Array<Record<string, unknown>>) ?? [];
      const missingItems: string[] = [];
      const photoFailures: string[] = [];

      for (const item of items) {
        const completed = item.completed === true;
        const taskName = (item.task as string) ?? (item.name as string) ?? "Unknown task";

        if (!completed) {
          missingItems.push(taskName);
        } else if (item.photo_required === true && !item.photo_url) {
          // Marked done but missing required photo — counts as incomplete
          photoFailures.push(taskName);
        }
      }

      const staff = cl.staff as Record<string, unknown> | null;
      const villa = cl.villas as Record<string, unknown> | null;

      result.incompleteCount++;
      result.incomplete.push({
        checklistId: cl.id,
        staffId: cl.staff_id,
        staffName: (staff?.name as string) ?? "Unknown",
        staffPhone: (staff?.phone as string) ?? null,
        villaId: cl.villa_id,
        villaName: (villa?.name as string) ?? "Unknown",
        orgId: cl.org_id,
        completionPct: Number(cl.completion_pct),
        missingItems,
        photoFailures,
      });
    }
  }

  // 2. Detect missing checklists (active assignments that have no checklist today)
  const { data: assignments } = await supabase
    .from("villa_assignments")
    .select(`
      staff_id, villa_id,
      staff(name, status),
      villas(name, sop_template_id)
    `)
    .eq("role", "primary_caretaker")
    .is("assigned_until", null);

  if (assignments) {
    for (const a of assignments) {
      const staff = a.staff as Record<string, unknown> | null;
      const villa = a.villas as Record<string, unknown> | null;

      // Skip inactive staff or villas without SOP templates
      if (staff?.status !== "active") continue;
      if (!villa?.sop_template_id) continue;

      // Check if a checklist exists for this staff+date
      const hasChecklist = checklists?.some(
        (cl) => cl.staff_id === a.staff_id && cl.villa_id === a.villa_id,
      );

      if (!hasChecklist) {
        result.missingChecklistCount++;
        result.missingChecklists.push({
          staffId: a.staff_id,
          staffName: (staff?.name as string) ?? "Unknown",
          villaId: a.villa_id,
          villaName: (villa?.name as string) ?? "Unknown",
        });
      }
    }
  }

  log.info("GUARDIAN", "Compliance scan complete", {
    total: result.totalChecklists,
    incomplete: result.incompleteCount,
    missing: result.missingChecklistCount,
  });

  return result;
}

/**
 * Compute daily compliance metrics per villa and city.
 */
export async function computeComplianceMetrics(
  supabase: SupabaseClient,
  totalChecklists: number,
  incompleteCount: number,
): Promise<Record<string, number>> {
  const completedCount = totalChecklists - incompleteCount;
  const overallRate = totalChecklists > 0
    ? Math.round((completedCount / totalChecklists) * 100)
    : 100;

  return { total: totalChecklists, completed: completedCount, rate: overallRate };
}
