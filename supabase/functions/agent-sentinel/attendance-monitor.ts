/**
 * SENTINEL Attendance Gap Detection.
 * 9 AM IST: send reminders to caretakers without attendance.
 * 10 AM IST: mark remaining as absent, create penalties, notify managers.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText, sendTemplate } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface AttendanceCheckResult {
  remindersSent: number;
  absentMarked: number;
  penaltiesCreated: number;
}

/**
 * Get the current IST hour.
 */
function getISTHour(): number {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  ).getHours();
}

/**
 * Run attendance gap checks. Only acts at 9 AM and 10 AM IST windows.
 */
export async function checkAttendanceGaps(supabase: SupabaseClient): Promise<AttendanceCheckResult> {
  const result: AttendanceCheckResult = { remindersSent: 0, absentMarked: 0, penaltiesCreated: 0 };
  const istHour = getISTHour();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  // Only act at 9 AM or 10 AM (±15 min window handled by pg_cron running every 15 min)
  if (istHour !== 9 && istHour !== 10) {
    return result;
  }

  // Find all active caretakers with villa assignments who haven't checked in
  const { data: missingStaff } = await supabase
    .from("staff")
    .select(`
      id, name, phone, org_id,
      villa_assignments!inner(villa_id, role)
    `)
    .eq("status", "active")
    .in("role", ["caretaker", "housekeeping"])
    .eq("villa_assignments.role", "primary_caretaker")
    .is("villa_assignments.assigned_until", null);

  if (!missingStaff || missingStaff.length === 0) return result;

  for (const staff of missingStaff) {
    // Check if attendance exists for today
    const { data: attendance } = await supabase
      .from("attendance")
      .select("id, status")
      .eq("staff_id", staff.id)
      .eq("date", today)
      .maybeSingle();

    if (attendance) continue; // Already marked (present, late, or absent)

    const villaId = (staff.villa_assignments as Array<Record<string, unknown>>)?.[0]?.villa_id as string | undefined;

    if (istHour === 9) {
      // 9 AM: Send reminder
      if (staff.phone) {
        await sendText(
          staff.phone,
          "Reminder: Please mark your attendance by sending a selfie with your location. Window closes at 10 AM.",
          "sentinel",
          villaId,
        );
        result.remindersSent++;
      }
    } else if (istHour === 10) {
      // 10 AM: Mark absent, create penalty, notify manager
      // Insert absent attendance record
      await supabase
        .from("attendance")
        .insert({
          org_id: staff.org_id,
          staff_id: staff.id,
          villa_id: villaId ?? null,
          date: today,
          status: "absent",
          geo_verified: false,
        });
      result.absentMarked++;

      // Create penalty
      const { data: rule } = await supabase
        .from("penalty_rules")
        .select("id, penalty_type, amount, auto_approve_threshold")
        .eq("org_id", staff.org_id)
        .eq("trigger_event", "attendance_absent")
        .eq("active", true)
        .maybeSingle();

      if (rule) {
        const autoApproved = rule.amount <= (rule.auto_approve_threshold ?? 500);
        await supabase
          .from("penalties")
          .insert({
            org_id: staff.org_id,
            staff_id: staff.id,
            villa_id: villaId ?? null,
            rule_id: rule.id,
            type: rule.penalty_type,
            amount: rule.amount,
            reason: "Absent — no attendance recorded by 10 AM",
            status: autoApproved ? "approved" : "pending",
            auto_generated: true,
          });
        result.penaltiesCreated++;
      }

      // Notify the caretaker
      if (staff.phone) {
        await sendText(
          staff.phone,
          `You have been marked absent today. A penalty of ₹${rule?.amount ?? 0} has been applied. Contact your manager if this is an error.`,
          "sentinel",
          villaId,
        );
      }

      // Notify manager
      await notifyManagerOfAbsence(supabase, staff.id, staff.name, villaId);

      // Activate backup caretaker
      if (villaId) {
        await activateBackup(supabase, villaId, staff.name);
      }

      log.info("SENTINEL", "Marked absent", { staffId: staff.id, staffName: staff.name });
    }
  }

  return result;
}

async function notifyManagerOfAbsence(
  supabase: SupabaseClient,
  staffId: string,
  staffName: string,
  villaId?: string,
): Promise<void> {
  const { data: staff } = await supabase
    .from("staff")
    .select("reports_to")
    .eq("id", staffId)
    .maybeSingle();

  if (!staff?.reports_to) return;

  const { data: manager } = await supabase
    .from("staff")
    .select("phone")
    .eq("id", staff.reports_to)
    .maybeSingle();

  if (manager?.phone) {
    const { data: villa } = villaId
      ? await supabase.from("villas").select("name").eq("id", villaId).maybeSingle()
      : { data: null };

    await sendText(
      manager.phone,
      `⚠️ Absent Alert: ${staffName} has not checked in at ${villa?.name ?? "assigned villa"}. Backup caretaker has been notified.`,
      "sentinel",
      villaId,
    );
  }
}

async function activateBackup(
  supabase: SupabaseClient,
  villaId: string,
  absentName: string,
): Promise<void> {
  const { data: backup } = await supabase
    .from("villa_assignments")
    .select("staff_id, staff(phone, name)")
    .eq("villa_id", villaId)
    .eq("role", "backup_caretaker")
    .is("assigned_until", null)
    .maybeSingle();

  if (!backup) return;

  const backupStaff = backup.staff as Record<string, unknown> | null;
  const backupPhone = backupStaff?.phone as string | undefined;
  const backupName = backupStaff?.name as string | undefined;

  if (backupPhone) {
    const { data: villa } = await supabase
      .from("villas")
      .select("name")
      .eq("id", villaId)
      .maybeSingle();

    await sendText(
      backupPhone,
      `${absentName} is absent today. You are the backup caretaker for ${villa?.name ?? "this villa"}. Please ensure all duties are covered.`,
      "sentinel",
      villaId,
    );

    log.info("SENTINEL", "Backup activated", { villaId, backupName });
  }
}
