"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";

interface SentimentChartProps {
  positive: number;
  neutral: number;
  negative: number;
}

const COLORS = { positive: "#22c55e", neutral: "#eab308", negative: "#ef4444" };

export function SentimentChart({ positive, neutral, negative }: SentimentChartProps) {
  const total = positive + neutral + negative;
  if (total === 0) {
    return <div className="flex h-48 items-center justify-center text-sm text-gray-400">No review data</div>;
  }

  const data = [
    { name: "Positive", value: positive, color: COLORS.positive },
    { name: "Neutral", value: neutral, color: COLORS.neutral },
    { name: "Negative", value: negative, color: COLORS.negative },
  ].filter((d) => d.value > 0);

  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-2 text-sm font-semibold text-gray-700">Sentiment Breakdown</h3>
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius={40} outerRadius={70} paddingAngle={3}>
            {data.map((entry, i) => <Cell key={i} fill={entry.color} />)}
          </Pie>
          <Tooltip formatter={(value: number) => `${value} reviews`} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="mt-1 text-center text-xs text-gray-500">{total} total reviews</div>
    </div>
  );
}
