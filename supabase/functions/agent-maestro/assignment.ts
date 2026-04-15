/**
 * MAESTRO Assignment Engine.
 * Deterministic scoring algorithm to find the best person to handle a ticket.
 *
 * Priority chain:
 * 1. Primary caretaker for the villa
 * 2. Backup caretaker for the villa
 * 3. Caretaker in the same city with lowest workload
 * 4. Maintenance tech with matching skills (for specialist categories)
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

// Categories that typically require a specialist
const SPECIALIST_CATEGORIES = ["plumbing", "electrical", "pool", "ac", "structural"];

// Max open tickets before a caretaker is considered overloaded
const MAX_OPEN_TICKETS = 5;

export interface AssignmentResult {
  assignedTo: string | null;
  assignedName: string | null;
  assignmentType: "primary_caretaker" | "backup_caretaker" | "city_pool" | "specialist" | "vendor" | "unassigned";
  suggestVendor: boolean;
}

/**
 * Find the best assignee for a ticket.
 */
export async function findBestAssignee(
  supabase: SupabaseClient,
  villaId: string,
  category: string,
  priority: string,
): Promise<AssignmentResult> {
  // 1. Get villa info for city context
  const { data: villa } = await supabase
    .from("villas")
    .select("id, city_id")
    .eq("id", villaId)
    .single();

  if (!villa) {
    return { assignedTo: null, assignedName: null, assignmentType: "unassigned", suggestVendor: false };
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  // 2. Try primary caretaker
  const primary = await tryAssignment(supabase, villaId, "primary_caretaker", today);
  if (primary) {
    return { ...primary, assignmentType: "primary_caretaker", suggestVendor: false };
  }

  // 3. Try backup caretaker
  const backup = await tryAssignment(supabase, villaId, "backup_caretaker", today);
  if (backup) {
    return { ...backup, assignmentType: "backup_caretaker", suggestVendor: false };
  }

  // 4. For specialist categories, try maintenance_tech in the same city
  if (SPECIALIST_CATEGORIES.includes(category)) {
    const specialist = await findSpecialist(supabase, villa.city_id, category, today);
    if (specialist) {
      return { ...specialist, assignmentType: "specialist", suggestVendor: false };
    }
    // No internal specialist — suggest vendor
    return { assignedTo: null, assignedName: null, assignmentType: "vendor", suggestVendor: true };
  }

  // 5. Find caretaker in same city with lowest workload
  const cityPool = await findCityPoolCandidate(supabase, villa.city_id, today);
  if (cityPool) {
    return { ...cityPool, assignmentType: "city_pool", suggestVendor: false };
  }

  // 6. No one available — suggest vendor for P1/P2, leave unassigned for P3/P4
  if (priority === "P1" || priority === "P2") {
    return { assignedTo: null, assignedName: null, assignmentType: "vendor", suggestVendor: true };
  }

  return { assignedTo: null, assignedName: null, assignmentType: "unassigned", suggestVendor: false };
}

/**
 * Check if a specific villa assignment role has an available caretaker.
 */
async function tryAssignment(
  supabase: SupabaseClient,
  villaId: string,
  role: string,
  today: string,
): Promise<{ assignedTo: string; assignedName: string } | null> {
  const { data: assignment } = await supabase
    .from("villa_assignments")
    .select("staff_id, staff(id, name, status)")
    .eq("villa_id", villaId)
    .eq("role", role)
    .is("assigned_until", null)
    .maybeSingle();

  if (!assignment?.staff_id) return null;

  const staff = assignment.staff as Record<string, unknown>;
  const staffId = assignment.staff_id;
  const staffName = (staff?.name as string) ?? "Unknown";

  // Check active status
  if (staff?.status !== "active") {
    log.info("MAESTRO", `${role} is not active`, { staffId, status: staff?.status });
    return null;
  }

  // Check attendance today
  const { data: attendance } = await supabase
    .from("attendance")
    .select("status")
    .eq("staff_id", staffId)
    .eq("date", today)
    .maybeSingle();

  if (!attendance || attendance.status === "absent") {
    log.info("MAESTRO", `${role} not present today`, { staffId });
    return null;
  }

  // Check workload (open ticket count)
  const { count } = await supabase
    .from("maintenance_tickets")
    .select("id", { count: "exact", head: true })
    .eq("assigned_to", staffId)
    .in("status", ["open", "assigned", "in_progress"]);

  if ((count ?? 0) >= MAX_OPEN_TICKETS) {
    log.info("MAESTRO", `${role} overloaded`, { staffId, openTickets: count });
    return null;
  }

  return { assignedTo: staffId, assignedName: staffName };
}

/**
 * Find a maintenance_tech with matching skills in the same city.
 */
async function findSpecialist(
  supabase: SupabaseClient,
  cityId: string,
  category: string,
  today: string,
): Promise<{ assignedTo: string; assignedName: string } | null> {
  const { data: techs } = await supabase
    .from("staff")
    .select("id, name")
    .eq("city_id", cityId)
    .eq("role", "maintenance_tech")
    .eq("status", "active");

  if (!techs || techs.length === 0) return null;

  // Find the tech with the lowest workload who is present today
  for (const tech of techs) {
    const { data: attendance } = await supabase
      .from("attendance")
      .select("status")
      .eq("staff_id", tech.id)
      .eq("date", today)
      .maybeSingle();

    if (!attendance || attendance.status === "absent") continue;

    const { count } = await supabase
      .from("maintenance_tickets")
      .select("id", { count: "exact", head: true })
      .eq("assigned_to", tech.id)
      .in("status", ["open", "assigned", "in_progress"]);

    if ((count ?? 0) < MAX_OPEN_TICKETS) {
      return { assignedTo: tech.id, assignedName: tech.name };
    }
  }

  return null;
}

/**
 * Find a caretaker in the same city with the lowest workload.
 */
async function findCityPoolCandidate(
  supabase: SupabaseClient,
  cityId: string,
  today: string,
): Promise<{ assignedTo: string; assignedName: string } | null> {
  // Get all active caretakers in the city
  const { data: caretakers } = await supabase
    .from("staff")
    .select("id, name")
    .eq("city_id", cityId)
    .in("role", ["caretaker", "housekeeping"])
    .eq("status", "active");

  if (!caretakers || caretakers.length === 0) return null;

  // Score each by workload (lower is better)
  let bestId: string | null = null;
  let bestName: string | null = null;
  let lowestWorkload = Infinity;

  for (const ct of caretakers) {
    // Must be present today
    const { data: attendance } = await supabase
      .from("attendance")
      .select("status")
      .eq("staff_id", ct.id)
      .eq("date", today)
      .maybeSingle();

    if (!attendance || attendance.status === "absent") continue;

    const { count } = await supabase
      .from("maintenance_tickets")
      .select("id", { count: "exact", head: true })
      .eq("assigned_to", ct.id)
      .in("status", ["open", "assigned", "in_progress"]);

    const workload = count ?? 0;
    if (workload < lowestWorkload && workload < MAX_OPEN_TICKETS) {
      lowestWorkload = workload;
      bestId = ct.id;
      bestName = ct.name;
    }
  }

  if (bestId && bestName) {
    return { assignedTo: bestId, assignedName: bestName };
  }

  return null;
}
