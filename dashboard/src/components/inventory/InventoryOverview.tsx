"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/ui/status-badge";

interface InventoryOverviewProps {
  villaId: string;
  villaName: string;
  bedroomCount: number;
}

interface InventoryItem {
  item: string;
  category: string;
  expected: number;
  actual: number;
  status: "ok" | "low" | "critical";
  lastAudited: string | null;
}

export function InventoryOverview({ villaId, villaName, bedroomCount }: InventoryOverviewProps) {
  const supabase = createClient();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      // Get villa's inventory template
      const { data: villa } = await supabase
        .from("villas")
        .select("inventory_template_id")
        .eq("id", villaId)
        .maybeSingle();

      if (!villa?.inventory_template_id) { setLoading(false); return; }

      const { data: template } = await supabase
        .from("inventory_templates")
        .select("items")
        .eq("id", villa.inventory_template_id)
        .maybeSingle();

      // Get latest audit
      const { data: audit } = await supabase
        .from("inventory_audits")
        .select("items, date")
        .eq("villa_id", villaId)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();

      const templateItems = (template?.items as Array<Record<string, unknown>>) ?? [];
      const auditItems = (audit?.items as Array<Record<string, unknown>>) ?? [];
      const auditDate = audit?.date ?? null;

      // Build audit lookup by item name
      const auditMap = new Map<string, number>();
      for (const a of auditItems) {
        const name = (a.item as string) ?? (a.name as string) ?? "";
        auditMap.set(name.toLowerCase(), Number(a.actual_qty ?? a.current ?? 0));
      }

      const computed: InventoryItem[] = templateItems.map((t) => {
        const name = (t.item as string) ?? (t.name as string) ?? "";
        const baseQty = Number(t.min_qty ?? t.base_qty ?? 1);
        const multiplier = t.multiplier as string | undefined;
        const expected = multiplier === "bedroom_count" ? baseQty * bedroomCount
          : multiplier === "guest_capacity" ? baseQty * bedroomCount * 2
          : baseQty;
        const actual = auditMap.get(name.toLowerCase()) ?? 0;
        const status: InventoryItem["status"] = actual >= expected ? "ok" : actual >= expected * 0.5 ? "low" : "critical";

        return { item: name, category: (t.category as string) ?? "", expected, actual, status, lastAudited: auditDate };
      });

      setItems(computed);
      setLoading(false);
    }
    load();
  }, [villaId, bedroomCount]);

  if (loading) return <div className="h-32 animate-pulse rounded-lg border bg-white" />;

  if (items.length === 0) {
    return <div className="rounded-lg border bg-white p-6 text-center text-sm text-gray-400">No inventory template assigned to this villa</div>;
  }

  const statusColor = { ok: "bg-green-100 text-green-700", low: "bg-yellow-100 text-yellow-700", critical: "bg-red-100 text-red-700" };

  return (
    <div className="rounded-lg border bg-white overflow-hidden">
      <div className="border-b bg-gray-50 px-4 py-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{villaName} Inventory</h3>
        {items[0]?.lastAudited && <span className="text-xs text-gray-400">Last audit: {items[0].lastAudited}</span>}
      </div>
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-gray-500">
          <tr>
            <th className="px-4 py-2">Item</th>
            <th className="px-4 py-2">Category</th>
            <th className="px-4 py-2 text-center">Expected</th>
            <th className="px-4 py-2 text-center">Actual</th>
            <th className="px-4 py-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {items.map((item, i) => (
            <tr key={i} className={item.status === "critical" ? "bg-red-50" : ""}>
              <td className="px-4 py-2 font-medium">{item.item}</td>
              <td className="px-4 py-2 capitalize text-gray-500 text-xs">{item.category}</td>
              <td className="px-4 py-2 text-center">{item.expected}</td>
              <td className="px-4 py-2 text-center font-mono">{item.actual}</td>
              <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusColor[item.status]}`}>{item.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
