"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { AttendanceCalendar } from "@/components/staff/AttendanceCalendar";
import { PenaltyLedger } from "@/components/staff/PenaltyLedger";
import { PerformanceChart } from "@/components/staff/PerformanceChart";
import { StatusBadge } from "@/components/ui/status-badge";
import { ArrowLeft, Phone, MapPin, Calendar, User } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";

export default function StaffDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const [staff, setStaff] = useState<Record<string, unknown> | null>(null);
  const [villas, setVillas] = useState<Array<{ name: string }>>([]);
  const [perfHistory, setPerfHistory] = useState<Array<{ week: string; score: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("staff")
        .select("*, cities(name), manager:reports_to(name)")
        .eq("id", params.id)
        .single();

      setStaff(data);

      // Get assigned villas
      const { data: assignments } = await supabase
        .from("villa_assignments")
        .select("villas(name)")
        .eq("staff_id", params.id)
        .is("assigned_until", null);

      setVillas(
        (assignments ?? []).map((a) => ({ name: (a.villas as Record<string, unknown>)?.name as string })),
      );

      // Get performance history from agent_runs (COACH logs)
      const { data: coachRuns } = await supabase
        .from("agent_runs")
        .select("metadata, started_at")
        .eq("agent_name", "COACH")
        .eq("status", "success")
        .order("started_at", { ascending: false })
        .limit(12);

      // Extract this staff's score from each run's metadata
      const history: Array<{ week: string; score: number }> = [];
      for (const run of coachRuns ?? []) {
        const leaderboard = (run.metadata as Record<string, unknown>)?.leaderboard as Record<string, unknown> | undefined;
        const orgTop = leaderboard?.orgTop5 as Array<Record<string, unknown>> | undefined;
        const entry = orgTop?.find((e) => e.staffId === params.id);
        if (entry) {
          history.push({
            week: format(new Date(run.started_at), "dd MMM"),
            score: Number(entry.score),
          });
        }
      }
      setPerfHistory(history.reverse());

      setLoading(false);
    }
    load();
  }, [params.id]);

  if (loading || !staff) {
    return <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>;
  }

  const city = staff.cities as Record<string, unknown> | null;
  const manager = staff.manager as Record<string, unknown> | null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/staff" className="rounded p-1 hover:bg-gray-100">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold">{staff.name as string}</h1>
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <span className="capitalize">{(staff.role as string).replace(/_/g, " ")}</span>
            <StatusBadge status={staff.status as string} />
          </div>
        </div>
      </div>

      {/* Profile section */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border bg-white p-4 space-y-2 text-sm">
          <div className="flex items-center gap-2 text-gray-600"><Phone className="h-4 w-4" /> {staff.phone as string}</div>
          <div className="flex items-center gap-2 text-gray-600"><MapPin className="h-4 w-4" /> {(city?.name as string) ?? "—"}</div>
          <div className="flex items-center gap-2 text-gray-600"><Calendar className="h-4 w-4" /> Joined {staff.joined_date ? format(new Date(staff.joined_date as string), "dd MMM yyyy") : "—"}</div>
          <div className="flex items-center gap-2 text-gray-600"><User className="h-4 w-4" /> Reports to: {(manager?.name as string) ?? "—"}</div>
          <div className="mt-2">
            <p className="text-xs text-gray-400">Assigned Villas</p>
            <p className="font-medium">{villas.map((v) => v.name).join(", ") || "None"}</p>
          </div>
        </div>

        {/* Performance chart */}
        <div className="md:col-span-2">
          <PerformanceChart data={perfHistory} currentScore={Number(staff.performance_score)} />
        </div>
      </div>

      {/* Attendance + Penalties side by side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-lg font-semibold">Attendance</h2>
          <AttendanceCalendar staffId={params.id} />
        </div>
        <div>
          <h2 className="mb-2 text-lg font-semibold">Penalty & Bonus Ledger</h2>
          <PenaltyLedger staffId={params.id} />
        </div>
      </div>
    </div>
  );
}
