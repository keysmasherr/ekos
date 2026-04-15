/**
 * ATLAS Villa Health Score Calculator.
 * Computes a weighted health score for each villa from 5 components.
 *
 * Formula:
 *   health = 0.35 * maintenance_compliance
 *          + 0.20 * guest_rating
 *          + 0.15 * sop_compliance
 *          + 0.15 * inventory_health
 *          + 0.15 * caretaker_score
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { HEALTH_WEIGHTS } from "../_shared/constants.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface HealthBreakdown {
  maintenance_compliance: number;
  guest_rating: number;
  sop_compliance: number;
  inventory_health: number;
  caretaker_score: number;
}

export interface VillaHealthResult {
  villaId: string;
  villaName: string;
  score: number;
  breakdown: HealthBreakdown;
}

export interface AtlasResult {
  villasProcessed: number;
  warnings: number;
  critical: number;
  emergency: number;
  scores: VillaHealthResult[];
}

/**
 * Compute health scores for all active villas.
 */
export async function computeAllHealthScores(supabase: SupabaseClient): Promise<AtlasResult> {
  const result: AtlasResult = { villasProcessed: 0, warnings: 0, critical: 0, emergency: 0, scores: [] };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const { data: villas } = await supabase
    .from("villas")
    .select("id, name, city_id")
    .eq("status", "active");

  if (!villas) return result;

  for (const villa of villas) {
    const breakdown = await computeBreakdown(supabase, villa.id);

    const score = Math.round(
      HEALTH_WEIGHTS.maintenance_compliance * breakdown.maintenance_compliance +
      HEALTH_WEIGHTS.guest_rating * breakdown.guest_rating +
      HEALTH_WEIGHTS.sop_compliance * breakdown.sop_compliance +
      HEALTH_WEIGHTS.inventory_health * breakdown.inventory_health +
      HEALTH_WEIGHTS.caretaker_score * breakdown.caretaker_score,
    );

    // Clamp to 0-100
    const clampedScore = Math.max(0, Math.min(100, score));

    // Update villa record
    await supabase
      .from("villas")
      .update({ health_score: clampedScore })
      .eq("id", villa.id);

    // Store in history
    await supabase
      .from("villa_health_history")
      .upsert(
        {
          villa_id: villa.id,
          date: today,
          health_score: clampedScore,
          breakdown,
        },
        { onConflict: "villa_id,date" },
      );

    result.villasProcessed++;
    result.scores.push({
      villaId: villa.id,
      villaName: villa.name,
      score: clampedScore,
      breakdown,
    });

    // Threshold alerts
    if (clampedScore < 30) {
      result.emergency++;
      await alertFounders(
        supabase,
        `🚨 EMERGENCY: ${villa.name}\nHealth score: ${clampedScore}/100\nBreakdown: Maint ${breakdown.maintenance_compliance}% | Guest ${breakdown.guest_rating}% | SOP ${breakdown.sop_compliance}% | Inv ${breakdown.inventory_health}% | Staff ${breakdown.caretaker_score}%`,
        villa.id,
      );
    } else if (clampedScore < 50) {
      result.critical++;
      await alertCityHead(supabase, villa.city_id, villa.name, clampedScore, villa.id);
    } else if (clampedScore < 70) {
      result.warnings++;
    }
  }

  log.info("ATLAS", "Health scores computed", {
    villas: result.villasProcessed,
    warnings: result.warnings,
    critical: result.critical,
    emergency: result.emergency,
  });

  return result;
}

/**
 * Compute the 5-component health breakdown for a single villa.
 */
async function computeBreakdown(
  supabase: SupabaseClient,
  villaId: string,
): Promise<HealthBreakdown> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86_400_000).toISOString();

  // 1. Maintenance Compliance: % of tickets resolved within SLA (last 30 days)
  const { data: tickets } = await supabase
    .from("maintenance_tickets")
    .select("sla_deadline, resolved_at")
    .eq("villa_id", villaId)
    .gte("created_at", thirtyDaysAgo);

  let maintenanceCompliance = 100; // Default: no tickets = perfect
  if (tickets && tickets.length > 0) {
    const withinSla = tickets.filter(
      (t) => t.resolved_at && t.sla_deadline && new Date(t.resolved_at) <= new Date(t.sla_deadline),
    ).length;
    maintenanceCompliance = Math.round((withinSla / tickets.length) * 100);
  }

  // 2. Guest Rating: avg from reviews, normalized to 0-100 (5-star scale)
  const { data: reviews } = await supabase
    .from("review_analysis")
    .select("rating")
    .eq("villa_id", villaId)
    .gte("created_at", ninetyDaysAgo)
    .not("rating", "is", null);

  let guestRating = 70; // Default if no reviews
  if (reviews && reviews.length > 0) {
    const avgRating = reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length;
    guestRating = Math.round(avgRating * 20); // 5-star → 100
  }

  // 3. SOP Compliance: avg completion % (last 30 days)
  const { data: checklists } = await supabase
    .from("sop_checklists")
    .select("completion_pct")
    .eq("villa_id", villaId)
    .gte("date", new Date(Date.now() - 30 * 86_400_000).toISOString().split("T")[0]);

  let sopCompliance = 50; // Default
  if (checklists && checklists.length > 0) {
    sopCompliance = Math.round(
      checklists.reduce((sum, c) => sum + Number(c.completion_pct), 0) / checklists.length,
    );
  }

  // 4. Inventory Health: % of items at or above min threshold
  const { data: latestAudit } = await supabase
    .from("inventory_audits")
    .select("items")
    .eq("villa_id", villaId)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();

  let inventoryHealth = 70; // Default
  if (latestAudit?.items) {
    const items = latestAudit.items as Array<Record<string, unknown>>;
    if (items.length > 0) {
      const atOrAbove = items.filter((item) => {
        const actual = Number(item.actual_qty ?? item.current ?? 0);
        const min = Number(item.min_qty ?? item.min_threshold ?? 0);
        return min <= 0 || actual >= min;
      }).length;
      inventoryHealth = Math.round((atOrAbove / items.length) * 100);
    }
  }

  // 5. Caretaker Score: primary caretaker's performance_score
  const { data: assignment } = await supabase
    .from("villa_assignments")
    .select("staff(performance_score)")
    .eq("villa_id", villaId)
    .eq("role", "primary_caretaker")
    .is("assigned_until", null)
    .maybeSingle();

  const caretakerScore = Number(
    (assignment?.staff as Record<string, unknown>)?.performance_score ?? 50,
  );

  return {
    maintenance_compliance: maintenanceCompliance,
    guest_rating: guestRating,
    sop_compliance: sopCompliance,
    inventory_health: inventoryHealth,
    caretaker_score: Math.round(caretakerScore),
  };
}

async function alertCityHead(
  supabase: SupabaseClient,
  cityId: string,
  villaName: string,
  score: number,
  villaId: string,
): Promise<void> {
  const { data: city } = await supabase
    .from("cities")
    .select("city_head_id")
    .eq("id", cityId)
    .maybeSingle();

  if (!city?.city_head_id) return;

  const { data: head } = await supabase
    .from("staff")
    .select("phone")
    .eq("id", city.city_head_id)
    .maybeSingle();

  if (head?.phone) {
    await sendText(
      head.phone,
      `🔴 Critical Villa: ${villaName}\nHealth score: ${score}/100\nThis villa needs attention.`,
      "atlas",
      villaId,
    );
  }
}

async function alertFounders(
  supabase: SupabaseClient,
  message: string,
  villaId: string,
): Promise<void> {
  const { data: founders } = await supabase
    .from("staff")
    .select("phone")
    .eq("role", "founder")
    .eq("status", "active");

  for (const f of founders ?? []) {
    if (f.phone) {
      await sendText(f.phone, message, "atlas", villaId);
    }
  }
}
