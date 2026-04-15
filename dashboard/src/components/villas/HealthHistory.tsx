"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { format, subDays } from "date-fns";

interface HealthHistoryProps {
  villaId: string;
}

export function HealthHistory({ villaId }: HealthHistoryProps) {
  const supabase = createClient();
  const [data, setData] = useState<Array<{ date: string; score: number }>>([]);

  useEffect(() => {
    async function load() {
      const ninetyDaysAgo = subDays(new Date(), 90).toISOString().split("T")[0];

      const { data: history } = await supabase
        .from("villa_health_history")
        .select("date, health_score")
        .eq("villa_id", villaId)
        .gte("date", ninetyDaysAgo)
        .order("date", { ascending: true });

      setData(
        (history ?? []).map((h) => ({
          date: format(new Date(h.date), "dd MMM"),
          score: Number(h.health_score),
        })),
      );
    }
    load();
  }, [villaId]);

  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">Health Score History (90 days)</h3>
      {data.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-gray-400">No history data</div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data}>
            <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
            <Tooltip />
            <ReferenceLine y={70} stroke="#22c55e" strokeDasharray="3 3" label={{ value: "Good", fontSize: 10 }} />
            <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="3 3" label={{ value: "Warning", fontSize: 10 }} />
            <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="3 3" label={{ value: "Critical", fontSize: 10 }} />
            <Line type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
