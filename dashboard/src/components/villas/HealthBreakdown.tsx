"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";

interface HealthBreakdownProps {
  breakdown: {
    maintenance_compliance: number;
    guest_rating: number;
    sop_compliance: number;
    inventory_health: number;
    caretaker_score: number;
  } | null;
  totalScore: number;
}

const COMPONENTS = [
  { key: "maintenance_compliance", label: "Maintenance", weight: 35, color: "#3b82f6" },
  { key: "guest_rating", label: "Guest Rating", weight: 20, color: "#8b5cf6" },
  { key: "sop_compliance", label: "SOP", weight: 15, color: "#22c55e" },
  { key: "inventory_health", label: "Inventory", weight: 15, color: "#f59e0b" },
  { key: "caretaker_score", label: "Caretaker", weight: 15, color: "#ec4899" },
];

export function HealthBreakdown({ breakdown, totalScore }: HealthBreakdownProps) {
  const scoreColor = totalScore >= 70 ? "text-green-600" : totalScore >= 50 ? "text-yellow-600" : "text-red-600";

  const chartData = COMPONENTS.map((c) => ({
    name: c.label,
    value: c.weight,
    color: c.color,
  }));

  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">Health Score Breakdown</h3>

      <div className="flex items-center gap-6">
        {/* Donut chart */}
        <div className="relative h-32 w-32 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={chartData} dataKey="value" innerRadius={35} outerRadius={55} paddingAngle={2}>
                {chartData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value: number, name: string) => [`${value}%`, name]} />
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className={`text-xl font-bold ${scoreColor}`}>{totalScore}</span>
          </div>
        </div>

        {/* Component scores */}
        <div className="flex-1 space-y-2">
          {COMPONENTS.map((c) => {
            const score = breakdown ? Number((breakdown as Record<string, number>)[c.key] ?? 0) : 0;
            return (
              <div key={c.key} className="flex items-center gap-3">
                <div className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
                <span className="w-24 text-xs text-gray-600">{c.label} ({c.weight}%)</span>
                <div className="h-1.5 flex-1 rounded-full bg-gray-200">
                  <div className="h-1.5 rounded-full" style={{ width: `${score}%`, backgroundColor: c.color }} />
                </div>
                <span className="w-8 text-right text-xs font-medium">{score}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
