"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { format } from "date-fns";

interface RestockOrdersProps {
  villaFilter?: string | null;
}

export function RestockOrders({ villaFilter }: RestockOrdersProps) {
  const supabase = createClient();
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    async function load() {
      let query = supabase
        .from("restock_orders")
        .select("id, status, items, created_at, villa_id, villas(name), orderer:ordered_by(name)")
        .order("created_at", { ascending: false })
        .limit(50);

      if (villaFilter) query = query.eq("villa_id", villaFilter);
      const { data } = await query;

      setOrders((data ?? []).map((o) => ({
        ...o,
        villa_name: (o.villas as Record<string, unknown>)?.name ?? "—",
        orderer_name: (o.orderer as Record<string, unknown>)?.name ?? "—",
        item_count: ((o.items as unknown[]) ?? []).length,
      })));
    }
    load();
  }, [villaFilter]);

  async function updateStatus(orderId: string, newStatus: string) {
    await supabase.from("restock_orders").update({ status: newStatus }).eq("id", orderId);
    setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status: newStatus } : o));
  }

  const columns = [
    { key: "villa_name", label: "Villa", sortable: true },
    { key: "item_count", label: "Items" },
    { key: "status", label: "Status", render: (r: Record<string, unknown>) => <StatusBadge status={r.status as string} /> },
    { key: "orderer_name", label: "Ordered By" },
    { key: "created_at", label: "Created", sortable: true, render: (r: Record<string, unknown>) => <span className="text-xs">{format(new Date(r.created_at as string), "dd MMM yyyy")}</span> },
    {
      key: "actions", label: "Actions", render: (r: Record<string, unknown>) => (
        <div className="flex gap-1">
          {r.status === "pending" && <button onClick={() => updateStatus(r.id as string, "ordered")} className="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-200">Mark Ordered</button>}
          {r.status === "ordered" && <button onClick={() => updateStatus(r.id as string, "delivered")} className="rounded bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 hover:bg-green-200">Mark Delivered</button>}
        </div>
      ),
    },
  ];

  return <DataTable columns={columns} data={orders as any} pageSize={10} emptyMessage="No restock orders" />;
}
