/**
 * ORACLE Seasonal Demand Analyzer.
 * Compares current booking trends against 4-year historical averages.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface SeasonalData {
  cityId: string;
  cityName: string;
  currentMonth: number;
  currentBookings: number;
  historicalAvg: number;
  trend: "above_average" | "below_average" | "normal";
  deviationPct: number;
  avgRevenue: number;
}

export async function analyzeSeasonalDemand(supabase: SupabaseClient): Promise<SeasonalData[]> {
  const now = new Date();
  const currentMonth = now.getMonth() + 1; // 1-12
  const currentYear = now.getFullYear();
  const results: SeasonalData[] = [];

  // Get all cities
  const { data: cities } = await supabase
    .from("cities")
    .select("id, name");

  if (!cities) return results;

  for (const city of cities) {
    // Current month bookings
    const monthStart = `${currentYear}-${String(currentMonth).padStart(2, "0")}-01`;
    const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
    const nextMonthYear = currentMonth === 12 ? currentYear + 1 : currentYear;
    const monthEnd = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;

    const { data: currentBookings } = await supabase
      .from("bookings")
      .select("id, total_amount, villa_id, villas!inner(city_id)")
      .eq("villas.city_id", city.id)
      .gte("check_in", monthStart)
      .lt("check_in", monthEnd)
      .not("status", "eq", "cancelled");

    const currentCount = currentBookings?.length ?? 0;
    const currentRevenue = (currentBookings ?? []).reduce(
      (sum, b) => sum + Number(b.total_amount ?? 0), 0,
    );

    // Historical average for this month (across previous years)
    const { data: historicalBookings } = await supabase
      .from("bookings")
      .select("id, total_amount, check_in, villa_id, villas!inner(city_id)")
      .eq("villas.city_id", city.id)
      .not("status", "eq", "cancelled");

    // Filter to same month in previous years client-side
    const historicalSameMonth = (historicalBookings ?? []).filter((b) => {
      const bDate = new Date(b.check_in);
      return bDate.getMonth() + 1 === currentMonth && bDate.getFullYear() < currentYear;
    });

    // Count distinct years for average
    const years = new Set(
      historicalSameMonth.map((b) => new Date(b.check_in).getFullYear()),
    );
    const numYears = Math.max(years.size, 1);
    const historicalAvg = Math.round(historicalSameMonth.length / numYears);

    // Determine trend
    let trend: SeasonalData["trend"] = "normal";
    let deviationPct = 0;
    if (historicalAvg > 0) {
      deviationPct = Math.round(((currentCount - historicalAvg) / historicalAvg) * 100);
      if (deviationPct > 20) trend = "above_average";
      else if (deviationPct < -20) trend = "below_average";
    }

    results.push({
      cityId: city.id,
      cityName: city.name,
      currentMonth,
      currentBookings: currentCount,
      historicalAvg,
      trend,
      deviationPct,
      avgRevenue: currentCount > 0 ? Math.round(currentRevenue / currentCount) : 0,
    });
  }

  return results;
}
