"use client";

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

interface CityOccupancyProps {
  data: Array<{ city_name: string; occupancy_pct: number }>;
}

export function CityOccupancy({ data }: CityOccupancyProps) {
  if (data.length === 0) {
    return <div className="flex h-64 items-center justify-center text-sm text-gray-400">No occupancy data</div>;
  }

  return (
    <div className="rounded-lg border bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">Occupancy by City</h3>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data}>
          <XAxis dataKey="city_name" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
          <Tooltip formatter={(value: number) => `${Number(value).toFixed(0)}%`} />
          <Bar dataKey="occupancy_pct" fill="#6366f1" radius={[4, 4, 0, 0]} name="Occupancy" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
