"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatCard } from "@/components/ui/stat-card";
import { InventoryOverview } from "@/components/inventory/InventoryOverview";
import { AuditForm } from "@/components/inventory/AuditForm";
import { RestockOrders } from "@/components/inventory/RestockOrders";
import { DamageLog } from "@/components/inventory/DamageLog";
import { Package, AlertTriangle, ClipboardList, ShieldAlert } from "lucide-react";

export default function InventoryPage() {
  const supabase = createClient();

  const [villas, setVillas] = useState<Array<{ id: string; name: string; bedroom_count: number; inventory_template_id: string | null }>>([]);
  const [selectedVilla, setSelectedVilla] = useState<string>("");
  const [showAudit, setShowAudit] = useState(false);
  const [showDamage, setShowDamage] = useState(false);
  const [metrics, setMetrics] = useState({ totalItems: 0, lowItems: 0, pendingAudits: 0, pendingRestocks: 0 });
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    async function load() {
      const { data: villaData } = await supabase
        .from("villas")
        .select("id, name, bedroom_count, inventory_template_id")
        .eq("status", "active")
        .order("name");
      setVillas(villaData ?? []);

      // Metrics
      const { count: restockCount } = await supabase
        .from("restock_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");

      setMetrics((prev) => ({ ...prev, pendingRestocks: restockCount ?? 0 }));
    }
    load();
  }, [refreshKey]);

  const villa = villas.find((v) => v.id === selectedVilla);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Inventory Management</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowAudit(true)} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <ClipboardList className="h-4 w-4" /> New Audit
          </button>
          <button onClick={() => setShowDamage(true)} className="flex items-center gap-2 rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">
            <ShieldAlert className="h-4 w-4" /> Log Damage
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Villas Tracked" value={villas.filter((v) => v.inventory_template_id).length} color="blue" icon={<Package className="h-5 w-5" />} />
        <StatCard label="Pending Restocks" value={metrics.pendingRestocks} color={metrics.pendingRestocks > 0 ? "yellow" : "green"} icon={<AlertTriangle className="h-5 w-5" />} />
      </div>

      {/* Villa selector */}
      <div>
        <label className="mb-1 block text-sm font-medium">View Villa Inventory</label>
        <select value={selectedVilla} onChange={(e) => setSelectedVilla(e.target.value)} className="w-full max-w-sm rounded border px-3 py-2 text-sm">
          <option value="">Select a villa...</option>
          {villas.filter((v) => v.inventory_template_id).map((v) => (
            <option key={v.id} value={v.id}>{v.name} ({v.bedroom_count} beds)</option>
          ))}
        </select>
      </div>

      {/* Per-villa inventory */}
      {villa && (
        <InventoryOverview
          key={`${selectedVilla}-${refreshKey}`}
          villaId={villa.id}
          villaName={villa.name}
          bedroomCount={villa.bedroom_count}
        />
      )}

      {/* Restock orders */}
      <div>
        <h2 className="mb-2 text-lg font-semibold">Restock Orders</h2>
        <RestockOrders villaFilter={selectedVilla || null} />
      </div>

      {/* Modals */}
      <AuditForm open={showAudit} onClose={() => setShowAudit(false)} villas={villas} onCompleted={() => setRefreshKey((k) => k + 1)} />
      <DamageLog open={showDamage} onClose={() => setShowDamage(false)} villas={villas} onLogged={() => setRefreshKey((k) => k + 1)} />
    </div>
  );
}
