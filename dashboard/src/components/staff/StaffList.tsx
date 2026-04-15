"use client";

import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";

interface StaffMember {
  id: string;
  name: string;
  role: string;
  city_name: string | null;
  villa_names: string;
  performance_score: number;
  attendance_pct: number;
  status: string;
}

interface StaffListProps {
  staff: StaffMember[];
  onRowClick: (staff: StaffMember) => void;
}

function ScoreBar({ value }: { value: number }) {
  const color = value >= 80 ? "bg-green-500" : value >= 60 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-16 rounded-full bg-gray-200">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="text-xs font-medium">{value}</span>
    </div>
  );
}

export function StaffList({ staff, onRowClick }: StaffListProps) {
  const columns = [
    { key: "name", label: "Name", sortable: true, render: (r: StaffMember) => <span className="font-medium">{r.name}</span> },
    { key: "role", label: "Role", sortable: true, render: (r: StaffMember) => <span className="capitalize text-gray-600">{r.role.replace(/_/g, " ")}</span> },
    { key: "city_name", label: "City", sortable: true },
    { key: "villa_names", label: "Villas", render: (r: StaffMember) => <span className="text-xs text-gray-500">{r.villa_names || "—"}</span> },
    { key: "performance_score", label: "Score", sortable: true, render: (r: StaffMember) => <ScoreBar value={Number(r.performance_score)} /> },
    { key: "attendance_pct", label: "Attendance", sortable: true, render: (r: StaffMember) => <span className="text-sm">{Number(r.attendance_pct).toFixed(0)}%</span> },
    { key: "status", label: "Status", render: (r: StaffMember) => <StatusBadge status={r.status} /> },
  ];

  return (
    <DataTable
      columns={columns}
      data={staff as any}
      pageSize={15}
      onRowClick={onRowClick as any}
      emptyMessage="No staff found"
    />
  );
}
