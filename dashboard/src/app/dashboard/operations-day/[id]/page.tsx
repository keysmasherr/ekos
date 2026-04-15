"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FrontendForm } from "@/components/operations-day/FrontendForm";
import { BackendForm } from "@/components/operations-day/BackendForm";
import { StatusBadge } from "@/components/ui/status-badge";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";

export default function OpsDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const [ops, setOps] = useState<Record<string, unknown> | null>(null);
  const [activeTab, setActiveTab] = useState<"frontend" | "backend">("frontend");
  const [loading, setLoading] = useState(true);

  async function load() {
    const { data } = await supabase
      .from("operations_day")
      .select("*, villas(name)")
      .eq("id", params.id)
      .single();
    setOps(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, [params.id]);

  if (loading || !ops) {
    return <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>;
  }

  const villaName = (ops.villas as Record<string, unknown>)?.name as string ?? "Villa";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/operations-day" className="rounded p-1 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></Link>
        <div>
          <h1 className="text-xl font-bold">Operations Day: {villaName}</h1>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>{format(new Date(ops.scheduled_date as string), "dd MMM yyyy")}</span>
            <StatusBadge status={ops.status as string} />
            {ops.frontend_completed && <span className="text-green-600">Site: Done</span>}
            {ops.backend_completed && <span className="text-purple-600">Office: Done</span>}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab("frontend")}
          className={`px-4 py-2 text-sm font-medium ${activeTab === "frontend" ? "border-b-2 border-blue-500 text-blue-600" : "text-gray-500 hover:text-gray-700"}`}
        >
          Site Inspection {ops.frontend_completed && "(Done)"}
        </button>
        <button
          onClick={() => setActiveTab("backend")}
          className={`px-4 py-2 text-sm font-medium ${activeTab === "backend" ? "border-b-2 border-purple-500 text-purple-600" : "text-gray-500 hover:text-gray-700"}`}
        >
          Office Backend {ops.backend_completed && "(Done)"}
        </button>
      </div>

      {activeTab === "frontend" ? (
        <FrontendForm opsId={params.id} villaName={villaName} initialData={(ops.frontend_form as Record<string, unknown>) ?? {}} onComplete={load} />
      ) : (
        <BackendForm opsId={params.id} villaName={villaName} initialData={(ops.backend_form as Record<string, unknown>) ?? {}} onComplete={load} />
      )}

      {/* Follow-up tickets */}
      {((ops.follow_up_tickets as string[]) ?? []).length > 0 && (
        <div className="rounded-lg border bg-yellow-50 p-4">
          <h3 className="mb-2 text-sm font-semibold text-yellow-800">Follow-up Tickets Generated</h3>
          <div className="flex flex-wrap gap-2">
            {((ops.follow_up_tickets as string[]) ?? []).map((tid) => (
              <Link key={tid} href="/dashboard/maintenance" className="rounded border bg-white px-2 py-1 font-mono text-xs text-blue-600 hover:underline">
                #{tid.substring(0, 8)}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
