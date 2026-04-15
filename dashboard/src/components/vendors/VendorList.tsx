"use client";

import { DataTable } from "@/components/ui/data-table";
import { Star } from "lucide-react";

interface Vendor {
  id: string;
  name: string;
  phone: string | null;
  categories: string[];
  cities: string[];
  rating: number;
  total_jobs: number;
  sla_compliance_pct: number;
  avg_cost: number;
  active: boolean;
}

interface VendorListProps {
  vendors: Vendor[];
  onRowClick: (vendor: Vendor) => void;
}

function RatingStars({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-1">
      <Star className={`h-3.5 w-3.5 ${rating >= 1 ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
      <span className="text-xs font-medium">{Number(rating).toFixed(1)}</span>
    </div>
  );
}

export function VendorList({ vendors, onRowClick }: VendorListProps) {
  const columns = [
    { key: "name", label: "Name", sortable: true, render: (r: Vendor) => <span className="font-medium">{r.name}</span> },
    { key: "phone", label: "Phone", render: (r: Vendor) => <span className="text-gray-600">{r.phone ?? "—"}</span> },
    { key: "categories", label: "Categories", render: (r: Vendor) => <span className="text-xs text-gray-500">{(r.categories ?? []).join(", ") || "—"}</span> },
    { key: "rating", label: "Rating", sortable: true, render: (r: Vendor) => <RatingStars rating={Number(r.rating)} /> },
    { key: "total_jobs", label: "Jobs", sortable: true },
    { key: "sla_compliance_pct", label: "SLA %", sortable: true, render: (r: Vendor) => <span className={Number(r.sla_compliance_pct) >= 90 ? "text-green-600" : "text-orange-600"}>{Number(r.sla_compliance_pct).toFixed(0)}%</span> },
    { key: "avg_cost", label: "Avg Cost", sortable: true, render: (r: Vendor) => <span className="font-mono text-xs">₹{Number(r.avg_cost).toLocaleString()}</span> },
    { key: "active", label: "Active", render: (r: Vendor) => <span className={r.active ? "text-green-600" : "text-gray-400"}>{r.active ? "Yes" : "No"}</span> },
  ];

  return <DataTable columns={columns} data={vendors as any} pageSize={15} onRowClick={onRowClick as any} emptyMessage="No vendors found" />;
}
