"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { StaffList } from "@/components/staff/StaffList";
import { Leaderboard } from "@/components/staff/Leaderboard";
import { CityFilter } from "@/components/ui/city-filter";
import { StatCard } from "@/components/ui/stat-card";
import { Users, UserCheck, Trophy } from "lucide-react";
import Link from "next/link";

export default function StaffPage() {
  const supabase = createClient();
  const router = useRouter();

  const [staff, setStaff] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState("all");
  const [leaderboard, setLeaderboard] = useState<Array<{ name: string; score: number; cityName: string | null; rank: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      // Staff with assignments
      let query = supabase
        .from("staff")
        .select("id, name, phone, role, status, performance_score, city_id, cities(name)")
        .in("status", ["active", "on_leave"])
        .order("performance_score", { ascending: false });

      if (cityFilter) query = query.eq("city_id", cityFilter);
      if (roleFilter !== "all") query = query.eq("role", roleFilter);

      const { data: staffData } = await query;

      // Get villa assignments for each
      const staffIds = (staffData ?? []).map((s) => s.id);
      const { data: assignments } = await supabase
        .from("villa_assignments")
        .select("staff_id, villas(name)")
        .in("staff_id", staffIds)
        .is("assigned_until", null);

      // Get attendance percentages from materialized view
      const { data: perf } = await supabase
        .from("mv_staff_performance")
        .select("staff_id, attendance_pct")
        .in("staff_id", staffIds);

      const perfMap = new Map<string, number>();
      for (const p of perf ?? []) perfMap.set(p.staff_id, Number(p.attendance_pct));

      const assignmentMap = new Map<string, string[]>();
      for (const a of assignments ?? []) {
        const list = assignmentMap.get(a.staff_id) ?? [];
        list.push((a.villas as Record<string, unknown>)?.name as string ?? "");
        assignmentMap.set(a.staff_id, list);
      }

      const mapped = (staffData ?? []).map((s) => ({
        ...s,
        city_name: (s.cities as Record<string, unknown>)?.name ?? "—",
        villa_names: (assignmentMap.get(s.id) ?? []).join(", "),
        attendance_pct: perfMap.get(s.id) ?? 0,
      }));

      setStaff(mapped);

      // Leaderboard (top 10)
      setLeaderboard(
        mapped.slice(0, 10).map((s, i) => ({
          name: s.name,
          score: Number(s.performance_score),
          cityName: s.city_name,
          rank: i + 1,
        })),
      );

      // Cities
      const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
      setCities(cityData ?? []);

      setLoading(false);
    }
    load();
  }, [cityFilter, roleFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Staff Management</h1>
        <Link
          href="/dashboard/staff/attendance"
          className="rounded border px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Attendance Dashboard
        </Link>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Total Staff" value={staff.length} color="blue" icon={<Users className="h-5 w-5" />} />
        <StatCard
          label="Active"
          value={staff.filter((s) => s.status === "active").length}
          color="green"
          icon={<UserCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Avg Score"
          value={staff.length > 0 ? Math.round(staff.reduce((s, r) => s + Number(r.performance_score), 0) / staff.length) : 0}
          color="yellow"
          icon={<Trophy className="h-5 w-5" />}
        />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          <option value="all">All Roles</option>
          <option value="caretaker">Caretaker</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="maintenance_tech">Maintenance Tech</option>
          <option value="team_lead">Team Lead</option>
          <option value="regional_manager">Regional Manager</option>
          <option value="city_head">City Head</option>
        </select>
        <CityFilter cities={cities} selected={cityFilter} onChange={setCityFilter} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Staff table */}
        <div className="lg:col-span-3">
          {loading ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
            </div>
          ) : (
            <StaffList
              staff={staff as any}
              onRowClick={(s: any) => router.push(`/dashboard/staff/${s.id}`)}
            />
          )}
        </div>

        {/* Leaderboard */}
        <div>
          <Leaderboard title="Top Performers" entries={leaderboard} />
        </div>
      </div>
    </div>
  );
}
