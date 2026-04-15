"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { KpiCards } from "@/components/dashboard/KpiCards";
import { AlertFeed } from "@/components/dashboard/AlertFeed";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { TicketCategoryChart } from "@/components/dashboard/TicketCategoryChart";
import { HealthDistribution } from "@/components/dashboard/HealthDistribution";
import { WeeklyTrend } from "@/components/dashboard/WeeklyTrend";
import { CityOccupancy } from "@/components/dashboard/CityOccupancy";
import { CityFilter } from "@/components/ui/city-filter";
import { format, subDays } from "date-fns";

export default function CommandCenter() {
  const { user } = useAuth();
  const supabase = createClient();

  const [pulseData, setPulseData] = useState<Record<string, unknown> | null>(null);
  const [activeBookings, setActiveBookings] = useState(0);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [villas, setVillas] = useState<Array<{ id: string; name: string; health_score: number }>>([]);
  const [ticketCategories, setTicketCategories] = useState<Array<{ category: string; count: number }>>([]);
  const [weeklyTrend, setWeeklyTrend] = useState<Array<{ date: string; created: number; resolved: number }>>([]);
  const [cityOccupancy, setCityOccupancy] = useState<Array<{ city_name: string; occupancy_pct: number }>>([]);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const loadData = useCallback(async () => {
    // Pulse dashboard KPIs
    let pulseQuery = supabase.from("mv_pulse_dashboard").select("*");
    if (selectedCity) {
      pulseQuery = pulseQuery.eq("city_id", selectedCity);
    }
    const { data: pulse } = await pulseQuery;

    if (pulse && pulse.length > 0) {
      // Aggregate across cities if showing all
      const aggregated = {
        total_villas: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.total_villas), 0),
        active_villas: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.active_villas), 0),
        avg_health_score: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.avg_health_score), 0) / pulse.length,
        total_open_tickets: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.total_open_tickets), 0),
        sla_breached_count: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.sla_breached_count), 0),
        avg_resolution_hours: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.avg_resolution_hours), 0) / pulse.length,
        occupancy_pct: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.occupancy_pct), 0) / pulse.length,
        revenue_mtd: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.revenue_mtd), 0),
        attendance_pct: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.attendance_pct), 0) / pulse.length,
        avg_guest_rating: pulse.reduce((s: number, r: Record<string, unknown>) => s + Number(r.avg_guest_rating), 0) / pulse.length,
      };
      setPulseData(aggregated);
      setCityOccupancy(
        pulse.map((r: Record<string, unknown>) => ({
          city_name: r.city_name as string,
          occupancy_pct: Number(r.occupancy_pct),
        })),
      );
    }

    // Active bookings count
    const { count } = await supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .in("status", ["confirmed", "checked_in"]);
    setActiveBookings(count ?? 0);

    // Cities
    const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
    setCities(cityData ?? []);

    // Villas
    let villaQuery = supabase.from("villas").select("id, name, health_score").eq("status", "active");
    if (selectedCity) villaQuery = villaQuery.eq("city_id", selectedCity);
    const { data: villaData } = await villaQuery;
    setVillas(villaData ?? []);

    // Ticket categories (30 days)
    const thirtyDaysAgo = subDays(new Date(), 30).toISOString();
    const { data: tickets } = await supabase
      .from("maintenance_tickets")
      .select("category")
      .gte("created_at", thirtyDaysAgo);

    const catCounts = new Map<string, number>();
    for (const t of tickets ?? []) {
      if (t.category) catCounts.set(t.category, (catCounts.get(t.category) ?? 0) + 1);
    }
    setTicketCategories(
      Array.from(catCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
    );

    // Weekly trend (14 days)
    const fourteenDaysAgo = subDays(new Date(), 14).toISOString();
    const { data: trendTickets } = await supabase
      .from("maintenance_tickets")
      .select("created_at, resolved_at")
      .gte("created_at", fourteenDaysAgo);

    const trendMap = new Map<string, { created: number; resolved: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = format(subDays(new Date(), i), "MM/dd");
      trendMap.set(d, { created: 0, resolved: 0 });
    }
    for (const t of trendTickets ?? []) {
      const cDay = format(new Date(t.created_at), "MM/dd");
      if (trendMap.has(cDay)) trendMap.get(cDay)!.created++;
      if (t.resolved_at) {
        const rDay = format(new Date(t.resolved_at), "MM/dd");
        if (trendMap.has(rDay)) trendMap.get(rDay)!.resolved++;
      }
    }
    setWeeklyTrend(Array.from(trendMap.entries()).map(([date, v]) => ({ date, ...v })));

    setLastUpdated(new Date());
  }, [selectedCity]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 60_000);
    return () => clearInterval(interval);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Command Center</h1>
          <p className="text-xs text-gray-400">Last updated: {format(lastUpdated, "HH:mm:ss")}</p>
        </div>
        <CityFilter cities={cities} selected={selectedCity} onChange={setSelectedCity} />
      </div>

      <KpiCards data={pulseData as any} activeBookings={activeBookings} />
      <QuickActions orgId={user?.orgId ?? null} villas={villas} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Recent Alerts</h3>
          <AlertFeed userId={user?.staffId ?? null} />
        </div>
        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TicketCategoryChart data={ticketCategories} />
            <HealthDistribution villas={villas} />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <WeeklyTrend data={weeklyTrend} />
            <CityOccupancy data={cityOccupancy} />
          </div>
        </div>
      </div>
    </div>
  );
}
