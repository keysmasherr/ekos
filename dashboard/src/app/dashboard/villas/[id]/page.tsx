"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { HealthBreakdown } from "@/components/villas/HealthBreakdown";
import { HealthHistory } from "@/components/villas/HealthHistory";
import { AmenityTracker } from "@/components/villas/AmenityTracker";
import { BookingCalendar } from "@/components/villas/BookingCalendar";
import { StatusBadge } from "@/components/ui/status-badge";
import { ArrowLeft, MapPin, Bed, Home, User, Phone } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";

export default function VillaDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const [villa, setVilla] = useState<Record<string, unknown> | null>(null);
  const [breakdown, setBreakdown] = useState<Record<string, number> | null>(null);
  const [team, setTeam] = useState<Array<{ role: string; name: string; id: string }>>([]);
  const [recentTickets, setRecentTickets] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  async function loadData() {
    const { data } = await supabase
      .from("villas")
      .select("*, cities(name), homeowners(name, phone)")
      .eq("id", params.id)
      .single();
    setVilla(data);

    // Health breakdown from today's history
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const { data: history } = await supabase
      .from("villa_health_history")
      .select("breakdown")
      .eq("villa_id", params.id)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle();
    setBreakdown(history?.breakdown as Record<string, number> | null);

    // Assigned team
    const { data: assignments } = await supabase
      .from("villa_assignments")
      .select("role, staff(id, name)")
      .eq("villa_id", params.id)
      .is("assigned_until", null);
    setTeam(
      (assignments ?? []).map((a) => ({
        role: a.role,
        name: (a.staff as Record<string, unknown>)?.name as string ?? "—",
        id: (a.staff as Record<string, unknown>)?.id as string ?? "",
      })),
    );

    // Recent tickets
    const { data: tickets } = await supabase
      .from("maintenance_tickets")
      .select("id, title, category, priority, status, created_at")
      .eq("villa_id", params.id)
      .order("created_at", { ascending: false })
      .limit(10);
    setRecentTickets(tickets ?? []);

    setLoading(false);
  }

  useEffect(() => { loadData(); }, [params.id]);

  if (loading || !villa) {
    return <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>;
  }

  const city = villa.cities as Record<string, unknown> | null;
  const owner = villa.homeowners as Record<string, unknown> | null;
  const amenities = (villa.amenities as Array<Record<string, unknown>>) ?? [];
  const scoreColor = Number(villa.health_score) >= 70 ? "text-green-600" : Number(villa.health_score) >= 50 ? "text-yellow-600" : "text-red-600";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/villas" className="rounded p-1 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{villa.name as string}</h1>
            <StatusBadge status={villa.status as string} />
            <span className={`text-2xl font-bold ${scoreColor}`}>{Math.round(Number(villa.health_score))}</span>
          </div>
          <p className="text-sm text-gray-500">{(city?.name as string) ?? ""} &middot; {(villa.property_type as string) ?? "villa"}</p>
        </div>
      </div>

      {/* Health section */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HealthBreakdown breakdown={breakdown as any} totalScore={Math.round(Number(villa.health_score))} />
        <HealthHistory villaId={params.id} />
      </div>

      {/* Property info + Team */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border bg-white p-4 space-y-2 text-sm">
          <h3 className="font-semibold text-gray-700">Property Info</h3>
          {villa.address && <div className="flex items-center gap-2 text-gray-600"><MapPin className="h-4 w-4" /> {villa.address as string}</div>}
          <div className="flex items-center gap-2 text-gray-600"><Bed className="h-4 w-4" /> {villa.bedroom_count as number} bedrooms</div>
          <div className="flex items-center gap-2 text-gray-600"><Home className="h-4 w-4" /> {(villa.property_type as string)}</div>
          {villa.latitude && <div className="text-xs text-gray-400">GPS: {Number(villa.latitude).toFixed(4)}, {Number(villa.longitude).toFixed(4)}</div>}
          {villa.onboarding_date && <div className="text-xs text-gray-400">Onboarded: {format(new Date(villa.onboarding_date as string), "dd MMM yyyy")}</div>}
          <div className="text-xs text-gray-400">Geo-fence: {villa.geo_fence_radius_m}m</div>
        </div>

        <div className="rounded-lg border bg-white p-4 space-y-2 text-sm">
          <h3 className="font-semibold text-gray-700">Homeowner</h3>
          {owner ? (
            <>
              <div className="flex items-center gap-2 text-gray-600"><User className="h-4 w-4" /> {owner.name as string}</div>
              {owner.phone && <div className="flex items-center gap-2 text-gray-600"><Phone className="h-4 w-4" /> {owner.phone as string}</div>}
            </>
          ) : (
            <p className="text-gray-400">No homeowner assigned</p>
          )}
        </div>

        <div className="rounded-lg border bg-white p-4 space-y-2 text-sm">
          <h3 className="font-semibold text-gray-700">Assigned Team</h3>
          {team.length === 0 ? (
            <p className="text-gray-400">No team assigned</p>
          ) : (
            team.map((t, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-xs capitalize text-gray-500">{t.role.replace(/_/g, " ")}</span>
                <Link href={`/dashboard/staff/${t.id}`} className="text-sm font-medium text-blue-600 hover:underline">{t.name}</Link>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Amenity tracker */}
      <div>
        <h2 className="mb-2 text-lg font-semibold">Amenities</h2>
        <AmenityTracker villaId={params.id} amenities={amenities as any} onUpdate={loadData} />
      </div>

      {/* Bookings + Recent tickets side by side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Bookings</h2>
          <BookingCalendar villaId={params.id} />
        </div>
        <div>
          <h2 className="mb-2 text-lg font-semibold">Recent Tickets</h2>
          <div className="rounded-lg border bg-white divide-y">
            {recentTickets.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-400">No recent tickets</div>
            ) : (
              recentTickets.map((t) => (
                <Link key={t.id as string} href={`/dashboard/maintenance`} className="flex items-center justify-between px-4 py-2 hover:bg-gray-50">
                  <div>
                    <span className="text-sm font-medium">{(t.title as string) ?? (t.category as string) ?? "Ticket"}</span>
                    <span className="ml-2 text-xs text-gray-400">{format(new Date(t.created_at as string), "dd MMM")}</span>
                  </div>
                  <div className="flex gap-2">
                    <StatusBadge status={t.status as string} />
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
