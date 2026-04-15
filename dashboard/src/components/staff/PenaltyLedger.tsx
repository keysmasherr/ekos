"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { format } from "date-fns";

interface PenaltyLedgerProps {
  staffId: string;
}

export function PenaltyLedger({ staffId }: PenaltyLedgerProps) {
  const supabase = createClient();
  const [penalties, setPenalties] = useState<Array<Record<string, unknown>>>([]);
  const [filter, setFilter] = useState<"all" | "fine" | "bonus" | "warning">("all");
  const [totals, setTotals] = useState({ fines: 0, bonuses: 0, net: 0 });

  useEffect(() => {
    async function load() {
      let query = supabase
        .from("penalties")
        .select("id, type, amount, reason, status, created_at, approved_by, approver:approved_by(name)")
        .eq("staff_id", staffId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (filter !== "all") query = query.eq("type", filter);

      const { data } = await query;
      setPenalties(data ?? []);

      // Compute totals (unfiltered)
      const { data: all } = await supabase
        .from("penalties")
        .select("type, amount, status")
        .eq("staff_id", staffId)
        .in("status", ["approved", "paid"]);

      const fines = (all ?? []).filter((p) => p.type === "fine").reduce((s, p) => s + Number(p.amount), 0);
      const bonuses = (all ?? []).filter((p) => p.type === "bonus").reduce((s, p) => s + Number(p.amount), 0);
      setTotals({ fines, bonuses, net: bonuses - fines });
    }
    load();
  }, [staffId, filter]);

  const columns = [
    { key: "created_at", label: "Date", sortable: true, render: (r: Record<string, unknown>) => <span className="text-xs">{format(new Date(r.created_at as string), "dd MMM")}</span> },
    { key: "type", label: "Type", render: (r: Record<string, unknown>) => <span className={`text-xs font-medium capitalize ${r.type === "fine" ? "text-red-600" : r.type === "bonus" ? "text-green-600" : "text-yellow-600"}`}>{r.type as string}</span> },
    { key: "amount", label: "Amount", render: (r: Record<string, unknown>) => <span className="font-mono text-sm">{r.type === "fine" ? "-" : "+"}₹{Number(r.amount).toLocaleString()}</span> },
    { key: "reason", label: "Reason", render: (r: Record<string, unknown>) => <span className="text-xs text-gray-600 line-clamp-1">{r.reason as string}</span> },
    { key: "status", label: "Status", render: (r: Record<string, unknown>) => <StatusBadge status={r.status as string} /> },
  ];

  return (
    <div className="space-y-3">
      {/* Totals */}
      <div className="flex gap-4 text-sm">
        <span className="text-red-600">Fines: ₹{totals.fines.toLocaleString()}</span>
        <span className="text-green-600">Bonuses: ₹{totals.bonuses.toLocaleString()}</span>
        <span className={totals.net >= 0 ? "font-semibold text-green-700" : "font-semibold text-red-700"}>
          Net: {totals.net >= 0 ? "+" : ""}₹{totals.net.toLocaleString()}
        </span>
      </div>

      {/* Filter */}
      <div className="flex gap-1">
        {(["all", "fine", "bonus", "warning"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded px-3 py-1 text-xs font-medium capitalize ${filter === f ? "bg-blue-100 text-blue-700" : "text-gray-500 hover:bg-gray-100"}`}
          >
            {f === "all" ? "All" : f + "s"}
          </button>
        ))}
      </div>

      <DataTable columns={columns} data={penalties as any} pageSize={10} emptyMessage="No penalties found" />
    </div>
  );
}
