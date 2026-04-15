/**
 * COACH Performance Calculator.
 * Gathers weekly performance data, computes scores, and builds city leaderboards.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface StaffPerformance {
  staffId: string;
  name: string;
  phone: string | null;
  language: string;
  role: string;
  cityId: string | null;
  cityName: string | null;
  sopPct: number;
  attendanceSummary: string;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  ticketsResolved: number;
  ticketsTotal: number;
  fines: number;
  bonuses: number;
  positivesMentions: number;
  negativeMentions: number;
  rank: number;
  totalInCity: number;
  performanceScore: number;
  tier: "high" | "average" | "low";
}

export interface LeaderboardEntry {
  staffId: string;
  name: string;
  score: number;
  cityName: string | null;
}

export interface CoachData {
  staff: StaffPerformance[];
  leaderboardByCity: Record<string, LeaderboardEntry[]>;
  leaderboardOrg: LeaderboardEntry[];
}

/**
 * Gather performance data for all active field staff.
 */
export async function gatherPerformanceData(supabase: SupabaseClient): Promise<CoachData> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const sevenDaysAgoDate = sevenDaysAgo.split("T")[0];

  // Fetch from materialized view for base data
  const { data: mvData } = await supabase
    .from("mv_staff_performance")
    .select("*")
    .in("role", ["caretaker", "housekeeping", "maintenance_tech", "team_lead"]);

  // Also fetch staff details for phone/language
  const { data: staffList } = await supabase
    .from("staff")
    .select("id, name, phone, preferred_language, role, city_id, cities(name)")
    .in("role", ["caretaker", "housekeeping", "maintenance_tech", "team_lead"])
    .eq("status", "active");

  if (!staffList) return { staff: [], leaderboardByCity: {}, leaderboardOrg: [] };

  const mvMap = new Map<string, Record<string, unknown>>();
  for (const row of mvData ?? []) {
    mvMap.set(row.staff_id, row);
  }

  const allStaff: StaffPerformance[] = [];

  for (const s of staffList) {
    const mv = mvMap.get(s.id) ?? {};
    const cityName = (s.cities as Record<string, unknown>)?.name as string | null;

    // Get this week's attendance breakdown
    const { data: attendance } = await supabase
      .from("attendance")
      .select("status")
      .eq("staff_id", s.id)
      .gte("date", sevenDaysAgoDate);

    const present = (attendance ?? []).filter((a) => a.status === "present").length;
    const late = (attendance ?? []).filter((a) => a.status === "late").length;
    const absent = (attendance ?? []).filter((a) => a.status === "absent").length;
    const attendanceSummary = `${present}P/${late}L/${absent}A out of 7 days`;

    // Get this week's tickets
    const { data: resolvedTickets } = await supabase
      .from("maintenance_tickets")
      .select("id")
      .eq("assigned_to", s.id)
      .in("status", ["resolved", "closed"])
      .gte("resolved_at", sevenDaysAgo);

    const { data: totalTickets } = await supabase
      .from("maintenance_tickets")
      .select("id")
      .eq("assigned_to", s.id)
      .gte("created_at", sevenDaysAgo);

    // This week's fines and bonuses
    const { data: penalties } = await supabase
      .from("penalties")
      .select("type, amount")
      .eq("staff_id", s.id)
      .in("status", ["approved", "paid"])
      .gte("created_at", sevenDaysAgo);

    const fines = (penalties ?? [])
      .filter((p) => p.type === "fine")
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const bonuses = (penalties ?? [])
      .filter((p) => p.type === "bonus")
      .reduce((sum, p) => sum + Number(p.amount), 0);

    // Compute performance score
    const sopPct = Number(mv.sop_compliance_pct ?? 50);
    const fineInverse = Math.max(0, 100 - fines / 10); // ₹1000 fines = 0
    const positives = Number(mv.guest_mentions_positive ?? 0);
    const negatives = Number(mv.guest_mentions_negative ?? 0);

    const performanceScore = Math.round(
      0.50 * sopPct +
      0.20 * fineInverse +
      0.15 * Math.min(positives * 20, 100) -
      0.15 * Math.min(negatives * 20, 100),
    );
    const clampedScore = Math.max(0, Math.min(100, performanceScore));

    let tier: StaffPerformance["tier"] = "average";
    if (clampedScore > 80) tier = "high";
    else if (clampedScore < 60) tier = "low";

    allStaff.push({
      staffId: s.id,
      name: s.name,
      phone: s.phone,
      language: s.preferred_language ?? "hi",
      role: s.role,
      cityId: s.city_id,
      cityName,
      sopPct,
      attendanceSummary,
      presentDays: present,
      lateDays: late,
      absentDays: absent,
      ticketsResolved: resolvedTickets?.length ?? 0,
      ticketsTotal: totalTickets?.length ?? 0,
      fines,
      bonuses,
      positivesMentions: positives,
      negativeMentions: negatives,
      rank: 0, // Filled below
      totalInCity: 0,
      performanceScore: clampedScore,
      tier,
    });
  }

  // Compute city rankings
  const byCity = new Map<string, StaffPerformance[]>();
  for (const s of allStaff) {
    const key = s.cityId ?? "unknown";
    const list = byCity.get(key) ?? [];
    list.push(s);
    byCity.set(key, list);
  }

  const leaderboardByCity: Record<string, LeaderboardEntry[]> = {};

  for (const [cityId, cityStaff] of byCity) {
    cityStaff.sort((a, b) => b.performanceScore - a.performanceScore);
    const cityName = cityStaff[0]?.cityName ?? "Unknown";

    leaderboardByCity[cityName] = [];
    cityStaff.forEach((s, i) => {
      s.rank = i + 1;
      s.totalInCity = cityStaff.length;
      leaderboardByCity[cityName].push({
        staffId: s.staffId,
        name: s.name,
        score: s.performanceScore,
        cityName,
      });
    });
  }

  // Org-wide leaderboard
  const leaderboardOrg = [...allStaff]
    .sort((a, b) => b.performanceScore - a.performanceScore)
    .slice(0, 20)
    .map((s) => ({
      staffId: s.staffId,
      name: s.name,
      score: s.performanceScore,
      cityName: s.cityName,
    }));

  return { staff: allStaff, leaderboardByCity, leaderboardOrg };
}

/**
 * Update staff.performance_score in the database.
 */
export async function updatePerformanceScores(
  supabase: SupabaseClient,
  staff: StaffPerformance[],
): Promise<number> {
  let updated = 0;
  for (const s of staff) {
    const { error } = await supabase
      .from("staff")
      .update({ performance_score: s.performanceScore })
      .eq("id", s.staffId);
    if (!error) updated++;
  }
  return updated;
}
