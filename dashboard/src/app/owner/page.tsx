"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { VillaOverview } from "@/components/owner/VillaOverview";
import { RevenueChart } from "@/components/owner/RevenueChart";
import { BlockDates } from "@/components/owner/BlockDates";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { format } from "date-fns";

export default function OwnerPortal() {
  const { user } = useAuth();
  const supabase = createClient();

  const [villa, setVilla] = useState<Record<string, unknown> | null>(null);
  const [stats, setStats] = useState({ activeBookings: 0, openTickets: 0, monthlyRevenue: 0, avgRating: 0 });
  const [recentTickets, setRecentTickets] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    async function load() {
      // Get owner's villa via homeowner record
      const { data: owner } = await supabase
        .from("homeowners")
        .select("id")
        .eq("phone", user!.phone ?? "")
        .maybeSingle();

      if (!owner) { setLoading(false); return; }

      const { data: villaData } = await supabase
        .from("villas")
        .select("id, name, health_score, property_type, bedroom_count, status")
        .eq("homeowner_id", owner.id)
        .eq("status", "active")
        .maybeSingle();

      if (!villaData) { setLoading(false); return; }
      setVilla(villaData);

      // Stats
      const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();

      const { count: bookingCount } = await supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("villa_id", villaData.id)
        .in("status", ["confirmed", "checked_in"])
        .gte("check_out", new Date().toISOString());

      const { count: ticketCount } = await supabase
        .from("maintenance_tickets")
        .select("id", { count: "exact", head: true })
        .eq("villa_id", villaData.id)
        .in("status", ["open", "assigned", "in_progress"]);

      const { data: monthBookings } = await supabase
        .from("bookings")
        .select("total_amount")
        .eq("villa_id", villaData.id)
        .gte("check_in", monthStart)
        .not("status", "eq", "cancelled");
      const revenue = (monthBookings ?? []).reduce((s, b) => s + Number(b.total_amount ?? 0), 0);

      const { data: reviews } = await supabase
        .from("review_analysis")
        .select("rating")
        .eq("villa_id", villaData.id)
        .not("rating", "is", null)
        .order("created_at", { ascending: false })
        .limit(20);
      const avgRating = reviews && reviews.length > 0
        ? Math.round(reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length * 10) / 10
        : 0;

      setStats({ activeBookings: bookingCount ?? 0, openTickets: ticketCount ?? 0, monthlyRevenue: revenue, avgRating });

      // Recent tickets (read-only)
      const { data: tickets } = await supabase
        .from("maintenance_tickets")
        .select("id, title, category, status, created_at")
        .eq("villa_id", villaData.id)
        .order("created_at", { ascending: false })
        .limit(10);
      setRecentTickets(tickets ?? []);

      setLoading(false);
    }
    load();
  }, [user]);

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>;
  }

  if (!villa) {
    return (
      <div className="text-center py-12">
        <h1 className="text-xl font-bold">No Villa Found</h1>
        <p className="text-gray-500">No active villa is linked to your account. Contact Ekostay for assistance.</p>
      </div>
    );
  }

  const ticketColumns = [
    { key: "title", label: "Issue", render: (r: Record<string, unknown>) => <span className="text-sm">{(r.title as string) ?? (r.category as string) ?? "Ticket"}</span> },
    { key: "status", label: "Status", render: (r: Record<string, unknown>) => <StatusBadge status={r.status as string} /> },
    { key: "created_at", label: "Date", render: (r: Record<string, unknown>) => <span className="text-xs text-gray-500">{format(new Date(r.created_at as string), "dd MMM yyyy")}</span> },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Villa</h1>

      <VillaOverview villa={villa as any} stats={stats} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RevenueChart villaId={villa.id as string} />
        <BlockDates villaId={villa.id as string} />
      </div>

      <div>
        <h2 className="mb-2 text-lg font-semibold">Recent Maintenance</h2>
        <DataTable columns={ticketColumns} data={recentTickets as any} pageSize={10} emptyMessage="No maintenance issues" />
      </div>
    </div>
  );
}
