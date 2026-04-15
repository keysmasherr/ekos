/**
 * SENTINEL Villa Health Drop Detection.
 * Alerts on significant health score drops and critically low scores.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface HealthCheckResult {
  dropsDetected: number;
  criticalVillas: number;
  emergencyVillas: number;
  alerts: Array<{ villaId: string; villaName: string; score: number; drop: number }>;
}

export async function checkHealthDrops(supabase: SupabaseClient): Promise<HealthCheckResult> {
  const result: HealthCheckResult = { dropsDetected: 0, criticalVillas: 0, emergencyVillas: 0, alerts: [] };

  const yesterday = new Date(Date.now() - 86_400_000).toISOString().split("T")[0];

  // Get all villas with their current score and yesterday's score
  const { data: villas } = await supabase
    .from("villas")
    .select("id, name, health_score, city_id")
    .eq("status", "active");

  if (!villas) return result;

  for (const villa of villas) {
    const score = Number(villa.health_score);

    // Get yesterday's score
    const { data: history } = await supabase
      .from("villa_health_history")
      .select("health_score")
      .eq("villa_id", villa.id)
      .eq("date", yesterday)
      .maybeSingle();

    const prevScore = history ? Number(history.health_score) : null;
    const drop = prevScore !== null ? prevScore - score : 0;

    // Health drop >10 points in 24 hours → alert city_head
    if (drop > 10) {
      result.dropsDetected++;
      result.alerts.push({
        villaId: villa.id,
        villaName: villa.name,
        score,
        drop: Math.round(drop),
      });

      const cityHead = await getCityHead(supabase, villa.city_id);
      if (cityHead) {
        await sendText(
          cityHead,
          `⚠️ Health Drop Alert\n${villa.name}: score dropped ${Math.round(drop)} points to ${score.toFixed(0)}\nPrevious: ${prevScore?.toFixed(0)} → Current: ${score.toFixed(0)}`,
          "sentinel",
          villa.id,
        );
      }
    }

    // Critical: below 50 → alert founders
    if (score < 50 && score >= 30) {
      result.criticalVillas++;
      await alertFounders(
        supabase,
        `🔴 Critical Villa: ${villa.name}\nHealth score: ${score.toFixed(0)}/100\nImmediate attention required.`,
        villa.id,
      );
    }

    // Emergency: below 30 → alert ALL founders
    if (score < 30) {
      result.emergencyVillas++;
      await alertFounders(
        supabase,
        `🚨 EMERGENCY: ${villa.name}\nHealth score: ${score.toFixed(0)}/100\nThis villa needs immediate intervention.`,
        villa.id,
      );
    }
  }

  if (result.dropsDetected > 0) {
    log.info("SENTINEL", "Health drops detected", {
      drops: result.dropsDetected,
      critical: result.criticalVillas,
      emergency: result.emergencyVillas,
    });
  }

  return result;
}

async function getCityHead(supabase: SupabaseClient, cityId: string): Promise<string | null> {
  const { data: city } = await supabase
    .from("cities")
    .select("city_head_id")
    .eq("id", cityId)
    .maybeSingle();

  if (!city?.city_head_id) return null;

  const { data: head } = await supabase
    .from("staff")
    .select("phone")
    .eq("id", city.city_head_id)
    .maybeSingle();

  return head?.phone ?? null;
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

  if (!founders) return;

  for (const founder of founders) {
    if (founder.phone) {
      await sendText(founder.phone, message, "sentinel", villaId);
    }
  }
}
