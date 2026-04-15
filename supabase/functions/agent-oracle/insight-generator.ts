/**
 * ORACLE Claude AI Insight Generator.
 * Compiles operational data and generates actionable insights.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";
import type { SeasonalData } from "./seasonal-analyzer.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface Insight {
  insight: string;
  recommendation: string;
  priority: "high" | "medium" | "low";
  affected_cities: string[];
  data_point: string;
}

/**
 * Generate AI-powered insights from compiled operational data.
 */
export async function generateInsights(
  supabase: SupabaseClient,
  seasonalData: SeasonalData[],
): Promise<Insight[]> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    log.warn("ORACLE", "ANTHROPIC_API_KEY not set, skipping insight generation");
    return [];
  }

  // Gather supplementary data
  const occupancyData = await getOccupancyData(supabase);
  const lowHealthVillas = await getLowHealthVillas(supabase);
  const maintenanceTrends = await getMaintenanceTrends(supabase);

  const prompt = `You are the analytics brain for Ekostay, an Indian villa hospitality company managing 150+ properties across 12 cities.

Analyze this operational data and generate 3-5 actionable insights:

Booking Trends (by city, current month vs historical):
${JSON.stringify(seasonalData, null, 2)}

Current Occupancy by City:
${JSON.stringify(occupancyData, null, 2)}

Villas with health score below 60:
${JSON.stringify(lowHealthVillas, null, 2)}

Maintenance trends (top categories this month):
${JSON.stringify(maintenanceTrends, null, 2)}

Generate insights in this JSON format:
[{
  "insight": "one-line finding",
  "recommendation": "specific action to take",
  "priority": "high | medium | low",
  "affected_cities": ["city names"],
  "data_point": "the number that backs this up"
}]

Focus on actionable recommendations that the ops team can act on this week.
Respond ONLY with valid JSON array. No explanation.`;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      log.error("ORACLE", `Claude API error: ${res.status}`);
      return [];
    }

    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const jsonStr = text.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
    const insights = JSON.parse(jsonStr) as Insight[];

    // Send high-priority insights immediately to founders
    const highPriority = insights.filter((i) => i.priority === "high");
    if (highPriority.length > 0) {
      await alertFoundersWithInsights(supabase, highPriority);
    }

    log.info("ORACLE", "Insights generated", {
      total: insights.length,
      high: highPriority.length,
    });

    return insights;
  } catch (error) {
    log.error("ORACLE", error, { action: "generate_insights" });
    return [];
  }
}

/**
 * Send weekly digest to founders (called on Mondays).
 */
export async function sendWeeklyDigest(
  supabase: SupabaseClient,
  insights: Insight[],
  seasonalData: SeasonalData[],
): Promise<number> {
  const dayOfWeek = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  ).getDay();

  // Only send on Monday (1)
  if (dayOfWeek !== 1) return 0;

  const { data: founders } = await supabase
    .from("staff")
    .select("phone, name")
    .eq("role", "founder")
    .eq("status", "active");

  if (!founders || founders.length === 0) return 0;

  // Compose digest
  const insightLines = insights
    .map((i, idx) => `${idx + 1}. [${i.priority.toUpperCase()}] ${i.insight}\n   → ${i.recommendation}`)
    .join("\n\n");

  const trendLines = seasonalData
    .filter((s) => s.trend !== "normal")
    .map((s) => `  ${s.cityName}: ${s.deviationPct > 0 ? "+" : ""}${s.deviationPct}% vs avg`)
    .join("\n");

  const message = `📊 EKOS Weekly Intelligence Brief\n\n🔍 Key Insights:\n${insightLines || "No major insights this week."}\n\n📈 Demand Trends:\n${trendLines || "All cities tracking normally."}\n\nPowered by ORACLE`;

  let sent = 0;
  for (const founder of founders) {
    if (founder.phone) {
      await sendText(founder.phone, message, "oracle");
      sent++;
    }
  }

  return sent;
}

// --- Helper data fetchers ---

async function getOccupancyData(supabase: SupabaseClient): Promise<Array<Record<string, unknown>>> {
  const { data } = await supabase
    .from("mv_pulse_dashboard")
    .select("city_name, occupancy_pct, total_villas, active_villas");

  return data ?? [];
}

async function getLowHealthVillas(supabase: SupabaseClient): Promise<Array<Record<string, unknown>>> {
  const { data } = await supabase
    .from("villas")
    .select("name, health_score, city_id, cities(name)")
    .eq("status", "active")
    .lt("health_score", 60)
    .order("health_score", { ascending: true })
    .limit(10);

  return (data ?? []).map((v) => ({
    name: v.name,
    score: v.health_score,
    city: (v.cities as Record<string, unknown>)?.name,
  }));
}

async function getMaintenanceTrends(supabase: SupabaseClient): Promise<Array<Record<string, unknown>>> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const { data } = await supabase
    .from("maintenance_tickets")
    .select("category")
    .gte("created_at", thirtyDaysAgo);

  // Count by category
  const counts = new Map<string, number>();
  for (const t of data ?? []) {
    if (t.category) {
      counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({ category, count }));
}

async function alertFoundersWithInsights(
  supabase: SupabaseClient,
  insights: Insight[],
): Promise<void> {
  const { data: founders } = await supabase
    .from("staff")
    .select("phone")
    .eq("role", "founder")
    .eq("status", "active");

  if (!founders) return;

  const message = insights
    .map((i) => `🚨 ${i.insight}\n→ ${i.recommendation}\nData: ${i.data_point}`)
    .join("\n\n");

  for (const f of founders) {
    if (f.phone) {
      await sendText(f.phone, `ORACLE High-Priority Alert:\n\n${message}`, "oracle");
    }
  }
}
