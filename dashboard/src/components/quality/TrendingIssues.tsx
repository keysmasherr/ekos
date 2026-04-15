"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export function TrendingIssues() {
  const supabase = createClient();
  const [data, setData] = useState<Array<{ category: string; count: number }>>([]);

  useEffect(() => {
    async function load() {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();

      const { data: reviews } = await supabase
        .from("review_analysis")
        .select("categories")
        .eq("sentiment", "negative")
        .gte("created_at", thirtyDaysAgo);

      // Flatten and count categories
      const counts = new Map<string, number>();
      for (const r of reviews ?? []) {
        const cats = (r.categories as string[]) ?? [];
        for (const cat of cats) {
          if (cat) counts.set(cat, (counts.get(cat) ?? 0) + 1);
        }
      }

      setData(
        Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([category, count]) => ({ category, count })),
      );
    }
    load();
  }, []);

  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-2 text-sm font-semibold text-gray-700">Trending Issues (Negative Reviews, 30d)</h3>
      {data.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-gray-400">No negative review categories</div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data} layout="vertical" margin={{ left: 60 }}>
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="category" tick={{ fontSize: 10 }} width={60} />
            <Tooltip />
            <Bar dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
