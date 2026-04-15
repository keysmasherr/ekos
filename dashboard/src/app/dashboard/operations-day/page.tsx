"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { ScheduleModal } from "@/components/operations-day/ScheduleModal";
import { PlusCircle } from "lucide-react";
import { format } from "date-fns";

export default function OperationsDayPage() {
  const supabase = createClient();
  const { user } = useAuth();
  const router = useRouter();

  const [opsDays, setOpsDays] = useState<Array<Record<string, unknown>>>([]);
  const [villas, setVillas] = useState<Array<{ id: string; name: string }>>([]);
  const [showSchedule, setShowSchedule] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const { data } = await supabase
      .from("operations_day")
      .select("id, scheduled_date, status, frontend_completed, backend_completed, villa_id, villas(name), follow_up_tickets")
      .order("scheduled_date", { ascending: false })
      .limit(50);

    setOpsDays(
      (data ?? []).map((d) => ({
        ...d,
        villa_name: (d.villas as Record<string, unknown>)?.name ?? "—",
        tickets_generated: ((d.follow_up_tickets as unknown[]) ?? []).length,
      })),
    );

    const { data: villaData } = await supabase.from("villas").select("id, name").eq("status", "active").order("name");
    setVillas(villaData ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const columns = [
    { key: "villa_name", label: "Villa", sortable: true },
    { key: "scheduled_date", label: "Date", sortable: true, render: (r: Record<string, unknown>) => format(new Date(r.scheduled_date as string), "dd MMM yyyy") },
    { key: "status", label: "Status", render: (r: Record<string, unknown>) => <StatusBadge status={r.status as string} /> },
    { key: "frontend_completed", label: "Site Form", render: (r: Record<string, unknown>) => <span className={r.frontend_completed ? "text-green-600" : "text-gray-400"}>{r.frontend_completed ? "Done" : "Pending"}</span> },
    { key: "backend_completed", label: "Office Form", render: (r: Record<string, unknown>) => <span className={r.backend_completed ? "text-green-600" : "text-gray-400"}>{r.backend_completed ? "Done" : "Pending"}</span> },
    { key: "tickets_generated", label: "Follow-ups", render: (r: Record<string, unknown>) => <span className="font-mono">{r.tickets_generated as number}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Operations Day</h1>
        <button onClick={() => setShowSchedule(true)} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          <PlusCircle className="h-4 w-4" /> Schedule New
        </button>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>
      ) : (
        <DataTable columns={columns} data={opsDays as any} pageSize={15} onRowClick={(r: any) => router.push(`/dashboard/operations-day/${r.id}`)} />
      )}

      <ScheduleModal open={showSchedule} onClose={() => setShowSchedule(false)} orgId={user?.orgId ?? ""} villas={villas} onScheduled={load} />
    </div>
  );
}
