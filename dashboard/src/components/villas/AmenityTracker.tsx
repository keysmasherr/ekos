"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/ui/status-badge";

interface Amenity {
  name: string;
  status: string;
  last_checked: string | null;
  next_amc_date: string | null;
  warranty_expiry: string | null;
}

interface AmenityTrackerProps {
  villaId: string;
  amenities: Amenity[];
  onUpdate: () => void;
}

const statusOptions = ["working", "under_repair", "broken"];

export function AmenityTracker({ villaId, amenities, onUpdate }: AmenityTrackerProps) {
  const supabase = createClient();
  const [editing, setEditing] = useState<number | null>(null);

  async function updateStatus(index: number, newStatus: string) {
    const updated = [...amenities];
    updated[index] = { ...updated[index], status: newStatus };

    await supabase
      .from("villas")
      .update({ amenities: updated })
      .eq("id", villaId);

    setEditing(null);
    onUpdate();
  }

  if (amenities.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-4 text-center text-sm text-gray-400">
        No amenities tracked for this villa
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-white overflow-hidden">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            <th className="px-4 py-2">Amenity</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Last Checked</th>
            <th className="px-4 py-2">Next AMC</th>
            <th className="px-4 py-2">Warranty</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {amenities.map((a, i) => (
            <tr key={i} className="hover:bg-gray-50">
              <td className="px-4 py-2 font-medium">{a.name}</td>
              <td className="px-4 py-2">
                {editing === i ? (
                  <select
                    defaultValue={a.status}
                    onChange={(e) => updateStatus(i, e.target.value)}
                    onBlur={() => setEditing(null)}
                    autoFocus
                    className="rounded border px-2 py-1 text-xs"
                  >
                    {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                ) : (
                  <button onClick={() => setEditing(i)} className="cursor-pointer">
                    <StatusBadge status={a.status ?? "working"} />
                  </button>
                )}
              </td>
              <td className="px-4 py-2 text-xs text-gray-500">{a.last_checked ?? "—"}</td>
              <td className="px-4 py-2 text-xs text-gray-500">{a.next_amc_date ?? "—"}</td>
              <td className="px-4 py-2 text-xs text-gray-500">{a.warranty_expiry ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
