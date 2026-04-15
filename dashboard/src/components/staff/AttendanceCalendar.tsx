"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay } from "date-fns";

interface AttendanceCalendarProps {
  staffId: string;
}

const statusColors: Record<string, string> = {
  present: "bg-green-400",
  late: "bg-yellow-400",
  absent: "bg-red-400",
  leave_approved: "bg-purple-400",
};

export function AttendanceCalendar({ staffId }: AttendanceCalendarProps) {
  const supabase = createClient();
  const [month, setMonth] = useState(new Date());
  const [records, setRecords] = useState<Record<string, { status: string; check_in_time: string | null; geo_verified: boolean }>>({});
  const [summary, setSummary] = useState({ present: 0, late: 0, absent: 0, leave: 0 });

  useEffect(() => {
    async function load() {
      const start = format(startOfMonth(month), "yyyy-MM-dd");
      const end = format(endOfMonth(month), "yyyy-MM-dd");

      const { data } = await supabase
        .from("attendance")
        .select("date, status, check_in_time, geo_verified")
        .eq("staff_id", staffId)
        .gte("date", start)
        .lte("date", end);

      const map: typeof records = {};
      const sum = { present: 0, late: 0, absent: 0, leave: 0 };

      for (const r of data ?? []) {
        map[r.date] = { status: r.status, check_in_time: r.check_in_time, geo_verified: r.geo_verified };
        if (r.status === "present") sum.present++;
        else if (r.status === "late") sum.late++;
        else if (r.status === "absent") sum.absent++;
        else if (r.status === "leave_approved") sum.leave++;
      }

      setRecords(map);
      setSummary(sum);
    }
    load();
  }, [staffId, month]);

  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const startPadding = getDay(startOfMonth(month)); // 0=Sun

  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&lt;</button>
        <h3 className="text-sm font-semibold">{format(month, "MMMM yyyy")}</h3>
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&gt;</button>
      </div>

      {/* Day labels */}
      <div className="mb-1 grid grid-cols-7 text-center text-xs text-gray-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startPadding }).map((_, i) => <div key={`pad-${i}`} />)}
        {days.map((day) => {
          const dateStr = format(day, "yyyy-MM-dd");
          const record = records[dateStr];
          const color = record ? (statusColors[record.status] ?? "bg-gray-200") : "bg-gray-100";
          const isToday = dateStr === format(new Date(), "yyyy-MM-dd");

          return (
            <div
              key={dateStr}
              className={`flex h-8 items-center justify-center rounded text-xs ${color} ${isToday ? "ring-2 ring-blue-500" : ""}`}
              title={record ? `${record.status}${record.check_in_time ? ` at ${format(new Date(record.check_in_time), "HH:mm")}` : ""}${record.geo_verified ? " (GPS OK)" : ""}` : "No data"}
            >
              {day.getDate()}
            </div>
          );
        })}
      </div>

      {/* Summary */}
      <div className="mt-3 flex gap-4 text-xs">
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-green-400" /> Present: {summary.present}</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-yellow-400" /> Late: {summary.late}</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-red-400" /> Absent: {summary.absent}</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-purple-400" /> Leave: {summary.leave}</span>
      </div>
    </div>
  );
}
