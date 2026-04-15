/**
 * GUARDIAN Penalty Generator.
 * Creates penalties for SOP non-compliance based on penalty_rules.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";
import type { IncompleteChecklist } from "./compliance-scan.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface PenaltyResult {
  penaltiesCreated: number;
  autoApproved: number;
  pendingApproval: number;
}

/**
 * Generate penalties for incomplete SOP checklists.
 */
export async function generatePenalties(
  supabase: SupabaseClient,
  incompleteChecklists: IncompleteChecklist[],
): Promise<PenaltyResult> {
  const result: PenaltyResult = { penaltiesCreated: 0, autoApproved: 0, pendingApproval: 0 };

  for (const cl of incompleteChecklists) {
    // Look up applicable penalty rules for SOP missed
    const { data: rules } = await supabase
      .from("penalty_rules")
      .select("id, name, condition, penalty_type, amount, auto_approve_threshold")
      .eq("org_id", cl.orgId)
      .eq("trigger_event", "sop_missed")
      .eq("active", true);

    if (!rules || rules.length === 0) continue;

    // Find the best matching rule based on conditions
    const rule = findMatchingRule(rules, cl);
    if (!rule) continue;

    // Build reason string
    const totalMissing = cl.missingItems.length + cl.photoFailures.length;
    const reasonParts: string[] = [];
    if (cl.missingItems.length > 0) {
      reasonParts.push(`Incomplete tasks: ${cl.missingItems.slice(0, 3).join(", ")}${cl.missingItems.length > 3 ? ` (+${cl.missingItems.length - 3} more)` : ""}`);
    }
    if (cl.photoFailures.length > 0) {
      reasonParts.push(`Missing photo proof: ${cl.photoFailures.slice(0, 2).join(", ")}`);
    }
    const reason = `SOP ${cl.completionPct.toFixed(0)}% complete at ${cl.villaName}. ${reasonParts.join(". ")}`;

    // Determine auto-approve
    const autoApproved = rule.amount <= (rule.auto_approve_threshold ?? 500);
    const status = autoApproved ? "approved" : "pending";

    // Create penalty
    const { data: penalty } = await supabase
      .from("penalties")
      .insert({
        org_id: cl.orgId,
        staff_id: cl.staffId,
        villa_id: cl.villaId,
        rule_id: rule.id,
        type: rule.penalty_type,
        amount: rule.amount,
        reason,
        status,
        auto_generated: true,
      })
      .select("id")
      .single();

    result.penaltiesCreated++;
    if (autoApproved) {
      result.autoApproved++;
    } else {
      result.pendingApproval++;
    }

    // Notify the caretaker
    if (cl.staffPhone) {
      if (rule.penalty_type === "warning") {
        await sendText(
          cl.staffPhone,
          `⚠️ SOP Warning: ${cl.villaName}\nCompletion: ${cl.completionPct.toFixed(0)}%\nPlease complete all tasks daily.`,
          "guardian",
          cl.villaId,
        );
      } else {
        await sendText(
          cl.staffPhone,
          `SOP Fine: ₹${rule.amount} at ${cl.villaName}\nCompletion: ${cl.completionPct.toFixed(0)}%\n${cl.missingItems.length} tasks incomplete.`,
          "guardian",
          cl.villaId,
        );
      }
    }

    // If pending approval, send to manager
    if (!autoApproved && penalty?.id) {
      await sendApprovalToManager(supabase, cl, penalty.id, rule.amount, reason);
    }

    log.info("GUARDIAN", "Penalty created", {
      staffId: cl.staffId,
      villaId: cl.villaId,
      amount: rule.amount,
      type: rule.penalty_type,
      autoApproved,
    });
  }

  return result;
}

interface PenaltyRule {
  id: string;
  name: string;
  condition: Record<string, unknown>;
  penalty_type: string;
  amount: number;
  auto_approve_threshold: number;
}

/**
 * Find the best matching penalty rule for an incomplete checklist.
 * Rules can have conditions like {completion_below_pct: 25} or {completion_below_pct: 50}.
 * We pick the most specific (strictest) matching rule.
 */
function findMatchingRule(
  rules: PenaltyRule[],
  checklist: IncompleteChecklist,
): PenaltyRule | null {
  // Sort by strictness: lower completion threshold = stricter rule
  const sorted = [...rules].sort((a, b) => {
    const aThreshold = (a.condition?.completion_below_pct as number) ?? 100;
    const bThreshold = (b.condition?.completion_below_pct as number) ?? 100;
    return aThreshold - bThreshold; // Strictest first
  });

  for (const rule of sorted) {
    const threshold = (rule.condition?.completion_below_pct as number) ?? 100;
    if (checklist.completionPct < threshold) {
      return rule;
    }
  }

  // If no condition-based match, use the first rule as default
  return rules[0];
}

async function sendApprovalToManager(
  supabase: SupabaseClient,
  cl: IncompleteChecklist,
  penaltyId: string,
  amount: number,
  reason: string,
): Promise<void> {
  // Find manager for the villa
  const { data: managerAssignment } = await supabase
    .from("villa_assignments")
    .select("staff(phone)")
    .eq("villa_id", cl.villaId)
    .eq("role", "manager")
    .maybeSingle();

  const managerPhone = (managerAssignment?.staff as Record<string, unknown>)?.phone as string | undefined;
  if (!managerPhone) return;

  await sendInteractiveButtons(
    managerPhone,
    "SOP Fine Approval",
    `Staff: ${cl.staffName}\nVilla: ${cl.villaName}\nAmount: ₹${amount}\n${reason}`,
    [
      { id: `approve_penalty_${penaltyId}`, title: "Approve" },
      { id: `reject_penalty_${penaltyId}`, title: "Reject" },
    ],
    "guardian",
    cl.villaId,
  );
}
