"use client";

import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";

interface Villa {
  id: string;
  name: string;
  city_name: string;
  health_score: number;
  bedroom_count: number;
  property_type: string;
  homeowner_name: string | null;
  caretaker_name: string | null;
  status: string;
}

interface VillaListProps {
  villas: Villa[];
  onRowClick: (villa: Villa) => void;
}

function HealthBar({ score }: { score: number }) {
  const color = score >= 90 ? "bg-green-500" : score >= 70 ? "bg-lime-500" : score >= 50 ? "bg-yellow-500" : score >= 30 ? "bg-orange-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 rounded-full bg-gray-200">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.min(100, score)}%` }} />
      </div>
      <span className="text-xs font-semibold">{Math.round(score)}</span>
    </div>
  );
}

export function VillaList({ villas, onRowClick }: VillaListProps) {
  const columns = [
    { key: "name", label: "Villa", sortable: true, render: (r: Villa) => <span className="font-medium">{r.name}</span> },
    { key: "city_name", label: "City", sortable: true },
    { key: "health_score", label: "Health", sortable: true, render: (r: Villa) => <HealthBar score={Number(r.health_score)} /> },
    { key: "bedroom_count", label: "Beds", sortable: true, className: "text-center" },
    { key: "property_type", label: "Type", render: (r: Villa) => <span className="capitalize text-gray-600">{r.property_type}</span> },
    { key: "homeowner_name", label: "Owner", render: (r: Villa) => <span className="text-gray-600">{r.homeowner_name ?? "—"}</span> },
    { key: "caretaker_name", label: "Caretaker", render: (r: Villa) => <span className="text-gray-600">{r.caretaker_name ?? "—"}</span> },
    { key: "status", label: "Status", render: (r: Villa) => <StatusBadge status={r.status} /> },
  ];

  return <DataTable columns={columns} data={villas as any} pageSize={15} onRowClick={onRowClick as any} emptyMessage="No villas found" />;
}
