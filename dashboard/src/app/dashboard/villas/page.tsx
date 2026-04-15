"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VillaList } from "@/components/villas/VillaList";
import { CityFilter } from "@/components/ui/city-filter";
import { StatCard } from "@/components/ui/stat-card";
import { Home, Heart, AlertTriangle } from "lucide-react";

const HEALTH_RANGES = ["all", "<30", "30-50", "50-70", "70-90", ">90"];

export default function VillasPage() {
  const supabase = createClient();
  const router = useRouter();

  const [villas, setVillas] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [healthFilter, setHealthFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      let query = supabase
        .from("villas")
        .select("id, name, health_score, bedroom_count, property_type, status, city_id, cities(name), homeowners(name)")
        .order("health_score", { ascending: true });

      if (statusFilter !== "all") query = query.eq("status", statusFilter);
      if (cityFilter) query = query.eq("city_id", cityFilter);

      const { data: villaData } = await query;

      // Get caretaker assignments
      const villaIds = (villaData ?? []).map((v) => v.id);
      const { data: assignments } = await supabase
        .from("villa_assignments")
        .select("villa_id, staff(name)")
        .in("villa_id", villaIds)
        .eq("role", "primary_caretaker")
        .is("assigned_until", null);

      const caretakerMap = new Map<string, string>();
      for (const a of assignments ?? []) {
        caretakerMap.set(a.villa_id, (a.staff as Record<string, unknown>)?.name as string ?? "");
      }

      let mapped = (villaData ?? []).map((v) => ({
        ...v,
        city_name: (v.cities as Record<string, unknown>)?.name ?? "—",
        homeowner_name: (v.homeowners as Record<string, unknown>)?.name ?? null,
        caretaker_name: caretakerMap.get(v.id) ?? null,
      }));

      // Health filter
      if (healthFilter !== "all") {
        mapped = mapped.filter((v) => {
          const s = Number(v.health_score);
          if (healthFilter === "<30") return s < 30;
          if (healthFilter === "30-50") return s >= 30 && s < 50;
          if (healthFilter === "50-70") return s >= 50 && s < 70;
          if (healthFilter === "70-90") return s >= 70 && s < 90;
          if (healthFilter === ">90") return s >= 90;
          return true;
        });
      }

      setVillas(mapped);

      const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
      setCities(cityData ?? []);
      setLoading(false);
    }
    load();
  }, [cityFilter, healthFilter, statusFilter]);

  const avgHealth = villas.length > 0
    ? Math.round(villas.reduce((s, v) => s + Number(v.health_score), 0) / villas.length)
    : 0;
  const criticalCount = villas.filter((v) => Number(v.health_score) < 50).length;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Villa Intelligence</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Total Villas" value={villas.length} color="blue" icon={<Home className="h-5 w-5" />} />
        <StatCard label="Avg Health" value={avgHealth} color={avgHealth >= 70 ? "green" : "yellow"} icon={<Heart className="h-5 w-5" />} />
        <StatCard label="Critical (<50)" value={criticalCount} color={criticalCount > 0 ? "red" : "green"} icon={<AlertTriangle className="h-5 w-5" />} />
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="onboarding">Onboarding</option>
        </select>
        <select value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          {HEALTH_RANGES.map((h) => <option key={h} value={h}>{h === "all" ? "All Health" : `Health ${h}`}</option>)}
        </select>
        <CityFilter cities={cities} selected={cityFilter} onChange={setCityFilter} />
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>
      ) : (
        <VillaList villas={villas as any} onRowClick={(v: any) => router.push(`/dashboard/villas/${v.id}`)} />
      )}
    </div>
  );
}
