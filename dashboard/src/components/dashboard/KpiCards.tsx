"use client";

import { StatCard } from "@/components/ui/stat-card";
import { Home, CalendarCheck, TrendingUp, IndianRupee, Wrench, AlertTriangle, UserCheck, Star } from "lucide-react";

interface PulseDashboard {
  total_villas: number;
  active_villas: number;
  avg_health_score: number;
  total_open_tickets: number;
  sla_breached_count: number;
  avg_resolution_hours: number;
  occupancy_pct: number;
  revenue_mtd: number;
  attendance_pct: number;
  avg_guest_rating: number;
}

interface KpiCardsProps {
  data: PulseDashboard | null;
  activeBookings: number;
}

export function KpiCards({ data, activeBookings }: KpiCardsProps) {
  if (!data) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg border bg-white" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <StatCard
        label="Active Villas"
        value={data.active_villas}
        color="blue"
        icon={<Home className="h-5 w-5" />}
      />
      <StatCard
        label="Active Bookings"
        value={activeBookings}
        color="green"
        icon={<CalendarCheck className="h-5 w-5" />}
      />
      <StatCard
        label="Occupancy"
        value={`${Number(data.occupancy_pct).toFixed(0)}%`}
        color="blue"
        icon={<TrendingUp className="h-5 w-5" />}
      />
      <StatCard
        label="Revenue MTD"
        value={`₹${formatLakhs(Number(data.revenue_mtd))}`}
        color="green"
        icon={<IndianRupee className="h-5 w-5" />}
      />
      <StatCard
        label="Open Tickets"
        value={data.total_open_tickets}
        color={data.total_open_tickets > 20 ? "red" : "yellow"}
        icon={<Wrench className="h-5 w-5" />}
      />
      <StatCard
        label="SLA Breaches"
        value={data.sla_breached_count}
        color="red"
        icon={<AlertTriangle className="h-5 w-5" />}
      />
      <StatCard
        label="Attendance Today"
        value={`${Number(data.attendance_pct).toFixed(0)}%`}
        color={Number(data.attendance_pct) > 90 ? "green" : "yellow"}
        icon={<UserCheck className="h-5 w-5" />}
      />
      <StatCard
        label="Guest Rating"
        value={`${Number(data.avg_guest_rating).toFixed(1)} / 5.0`}
        color={Number(data.avg_guest_rating) >= 4 ? "green" : "yellow"}
        icon={<Star className="h-5 w-5" />}
      />
    </div>
  );
}

function formatLakhs(amount: number): string {
  if (amount >= 10_000_000) return `${(amount / 10_000_000).toFixed(1)}Cr`;
  if (amount >= 100_000) return `${(amount / 100_000).toFixed(1)}L`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(1)}K`;
  return String(Math.round(amount));
}
