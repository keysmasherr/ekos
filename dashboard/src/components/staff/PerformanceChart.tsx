"use client";

import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

interface PerformanceChartProps {
  data: Array<{ week: string; score: number }>;
  currentScore: number;
}

export function PerformanceChart({ data, currentScore }: PerformanceChartProps) {
  const color = currentScore >= 80 ? "#22c55e" : currentScore >= 60 ? "#eab308" : "#ef4444";

  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700">Performance Trend</h3>
        <div className="flex items-center gap-2">
          <div className="h-10 w-10 rounded-full border-4" style={{ borderColor: color, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span className="text-xs font-bold">{currentScore}</span>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-gray-400">No history</div>
      ) : (
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={data}>
            <XAxis dataKey="week" tick={{ fontSize: 10 }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
            <Tooltip />
            <ReferenceLine y={80} stroke="#22c55e" strokeDasharray="3 3" />
            <ReferenceLine y={60} stroke="#eab308" strokeDasharray="3 3" />
            <Line type="monotone" dataKey="score" stroke={color} strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
