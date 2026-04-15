"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

interface HealthDistributionProps {
  villas: Array<{ health_score: number }>;
}

const RANGES = [
  { label: "0-30", min: 0, max: 30, color: "#ef4444" },
  { label: "30-50", min: 30, max: 50, color: "#f97316" },
  { label: "50-70", min: 50, max: 70, color: "#eab308" },
  { label: "70-90", min: 70, max: 90, color: "#84cc16" },
  { label: "90-100", min: 90, max: 101, color: "#22c55e" },
];

export function HealthDistribution({ villas }: HealthDistributionProps) {
  const data = RANGES.map((r) => ({
    range: r.label,
    count: villas.filter((v) => Number(v.health_score) >= r.min && Number(v.health_score) < r.max).length,
    color: r.color,
  }));

  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">Villa Health Distribution</h3>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data}>
          <XAxis dataKey="range" tick={{ fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
