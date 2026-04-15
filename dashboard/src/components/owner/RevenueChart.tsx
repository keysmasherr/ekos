"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";

interface RevenueChartProps {
  villaId: string;
}

export function RevenueChart({ villaId }: RevenueChartProps) {
  const supabase = createClient();
  const [data, setData] = useState<Array<{ month: string; revenue: number }>>([]);

  useEffect(() => {
    async function load() {
      const months: Array<{ month: string; revenue: number }> = [];

      for (let i = 11; i >= 0; i--) {
        const d = subMonths(new Date(), i);
        const start = startOfMonth(d).toISOString();
        const end = endOfMonth(d).toISOString();

        const { data: bookings } = await supabase
          .from("bookings")
          .select("total_amount")
          .eq("villa_id", villaId)
          .gte("check_in", start)
          .lte("check_in", end)
          .not("status", "eq", "cancelled");

        const revenue = (bookings ?? []).reduce((s, b) => s + Number(b.total_amount ?? 0), 0);
        months.push({ month: format(d, "MMM"), revenue });
      }

      setData(months);
    }
    load();
  }, [villaId]);

  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-gray-700">Monthly Revenue (12 months)</h3>
      {data.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-gray-400">Loading...</div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data}>
            <XAxis dataKey="month" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
            <Tooltip formatter={(v: number) => `₹${v.toLocaleString()}`} />
            <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
