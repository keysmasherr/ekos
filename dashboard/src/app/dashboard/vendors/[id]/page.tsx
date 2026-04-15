"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { VendorForm } from "@/components/vendors/VendorForm";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { StatCard } from "@/components/ui/stat-card";
import { ArrowLeft, Star, Clock, IndianRupee, CheckCircle, Pencil } from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";

export default function VendorDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const [vendor, setVendor] = useState<Record<string, unknown> | null>(null);
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [showEdit, setShowEdit] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const { data } = await supabase.from("vendors").select("*").eq("id", params.id).single();
    setVendor(data);

    // Job history
    const { data: tickets } = await supabase
      .from("maintenance_tickets")
      .select("id, title, category, priority, status, material_cost, vendor_cost, created_at, resolved_at, villas(name)")
      .eq("vendor_id", params.id)
      .order("created_at", { ascending: false })
      .limit(50);

    setJobs((tickets ?? []).map((t) => ({
      ...t,
      villa_name: (t.villas as Record<string, unknown>)?.name ?? "—",
      total_cost: Number(t.material_cost ?? 0) + Number(t.vendor_cost ?? 0),
    })));

    const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
    setCities(cityData ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [params.id]);

  if (loading || !vendor) {
    return <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>;
  }

  const jobColumns = [
    { key: "villa_name", label: "Villa" },
    { key: "category", label: "Category", render: (r: Record<string, unknown>) => <span className="capitalize text-sm">{r.category as string}</span> },
    { key: "priority", label: "Priority", render: (r: Record<string, unknown>) => <PriorityBadge priority={r.priority as string} compact /> },
    { key: "status", label: "Status", render: (r: Record<string, unknown>) => <StatusBadge status={r.status as string} /> },
    { key: "total_cost", label: "Cost", render: (r: Record<string, unknown>) => <span className="font-mono text-xs">₹{Number(r.total_cost).toLocaleString()}</span> },
    { key: "created_at", label: "Date", render: (r: Record<string, unknown>) => <span className="text-xs">{format(new Date(r.created_at as string), "dd MMM yyyy")}</span> },
  ];

  // Cost by category
  const costByCategory = new Map<string, number>();
  for (const j of jobs) {
    const cat = j.category as string ?? "other";
    costByCategory.set(cat, (costByCategory.get(cat) ?? 0) + Number(j.total_cost));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/vendors" className="rounded p-1 hover:bg-gray-100"><ArrowLeft className="h-5 w-5" /></Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{vendor.name as string}</h1>
          <p className="text-sm text-gray-500">{vendor.phone as string ?? "No phone"} &middot; {(vendor.categories as string[])?.join(", ") ?? "No categories"}</p>
        </div>
        <button onClick={() => setShowEdit(true)} className="flex items-center gap-1.5 rounded border px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
          <Pencil className="h-3.5 w-3.5" /> Edit
        </button>
      </div>

      {/* Performance metrics */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Rating" value={`${Number(vendor.rating).toFixed(1)}/5`} color="yellow" icon={<Star className="h-5 w-5" />} />
        <StatCard label="Total Jobs" value={vendor.total_jobs as number} color="blue" icon={<CheckCircle className="h-5 w-5" />} />
        <StatCard label="SLA Compliance" value={`${Number(vendor.sla_compliance_pct).toFixed(0)}%`} color={Number(vendor.sla_compliance_pct) >= 90 ? "green" : "yellow"} icon={<Clock className="h-5 w-5" />} />
        <StatCard label="Avg Cost" value={`₹${Number(vendor.avg_cost).toLocaleString()}`} color="gray" icon={<IndianRupee className="h-5 w-5" />} />
      </div>

      {/* Cost by category */}
      {costByCategory.size > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">Cost by Category</h3>
          <div className="flex flex-wrap gap-3">
            {Array.from(costByCategory.entries()).sort((a, b) => b[1] - a[1]).map(([cat, cost]) => (
              <div key={cat} className="rounded border px-3 py-1.5 text-center">
                <p className="text-xs capitalize text-gray-500">{cat}</p>
                <p className="font-mono text-sm font-medium">₹{cost.toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Job history */}
      <div>
        <h2 className="mb-2 text-lg font-semibold">Job History</h2>
        <DataTable columns={jobColumns} data={jobs as any} pageSize={15} emptyMessage="No jobs yet" />
      </div>

      <VendorForm open={showEdit} onClose={() => setShowEdit(false)} vendor={vendor} cities={cities} onSaved={() => { setShowEdit(false); load(); }} />
    </div>
  );
}
