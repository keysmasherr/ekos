/**
 * SENTINEL Negative Review Cluster Detection.
 * Alerts when a villa accumulates 3+ negative reviews in 7 days.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface ReviewCheckResult {
  clustersDetected: number;
  alerts: Array<{ villaId: string; villaName: string; negativeCount: number }>;
}

export async function checkReviewClusters(supabase: SupabaseClient): Promise<ReviewCheckResult> {
  const result: ReviewCheckResult = { clustersDetected: 0, alerts: [] };

  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

  // Find villas with 3+ negative reviews in the last 7 days
  // Supabase REST doesn't support GROUP BY + HAVING natively,
  // so we fetch recent negatives and aggregate client-side
  const { data: negativeReviews } = await supabase
    .from("review_analysis")
    .select("villa_id")
    .eq("sentiment", "negative")
    .gte("created_at", sevenDaysAgo)
    .not("villa_id", "is", null);

  if (!negativeReviews || negativeReviews.length === 0) return result;

  // Count per villa
  const counts = new Map<string, number>();
  for (const r of negativeReviews) {
    if (r.villa_id) {
      counts.set(r.villa_id, (counts.get(r.villa_id) ?? 0) + 1);
    }
  }

  // Alert for villas with 3+ negative reviews
  for (const [villaId, count] of counts) {
    if (count < 3) continue;

    result.clustersDetected++;

    // Get villa info
    const { data: villa } = await supabase
      .from("villas")
      .select("name, city_id")
      .eq("id", villaId)
      .maybeSingle();

    const villaName = villa?.name ?? "Unknown Villa";
    result.alerts.push({ villaId, villaName, negativeCount: count });

    // Alert manager
    const { data: managerAssignment } = await supabase
      .from("villa_assignments")
      .select("staff(phone)")
      .eq("villa_id", villaId)
      .eq("role", "manager")
      .maybeSingle();

    const managerPhone = (managerAssignment?.staff as Record<string, unknown>)?.phone as string | undefined;
    if (managerPhone) {
      await sendText(
        managerPhone,
        `⚠️ Review Alert: ${villaName} has received ${count} negative reviews in the past 7 days. Please investigate and address recurring issues.`,
        "sentinel",
        villaId,
      );
    }

    // Alert city head
    if (villa?.city_id) {
      const { data: city } = await supabase
        .from("cities")
        .select("city_head_id")
        .eq("id", villa.city_id)
        .maybeSingle();

      if (city?.city_head_id) {
        const { data: head } = await supabase
          .from("staff")
          .select("phone")
          .eq("id", city.city_head_id)
          .maybeSingle();

        if (head?.phone) {
          await sendText(
            head.phone,
            `⚠️ Review Cluster: ${villaName} — ${count} negative reviews in 7 days. Manager has been notified.`,
            "sentinel",
            villaId,
          );
        }
      }
    }

    log.info("SENTINEL", "Negative review cluster", { villaId, villaName, count });
  }

  return result;
}
