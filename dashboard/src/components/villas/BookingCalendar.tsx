"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths } from "date-fns";

interface BookingCalendarProps {
  villaId: string;
}

const sourceColors: Record<string, string> = {
  airbnb: "bg-red-200",
  booking: "bg-blue-200",
  mmt: "bg-yellow-200",
  direct: "bg-green-200",
  website: "bg-purple-200",
  other: "bg-gray-200",
};

export function BookingCalendar({ villaId }: BookingCalendarProps) {
  const supabase = createClient();
  const [month, setMonth] = useState(new Date());
  const [bookings, setBookings] = useState<Array<{ check_in: string; check_out: string; guest_name: string; source: string }>>([]);

  useEffect(() => {
    async function load() {
      const start = format(startOfMonth(month), "yyyy-MM-dd");
      const end = format(endOfMonth(addMonths(month, 0)), "yyyy-MM-dd");

      const { data } = await supabase
        .from("bookings")
        .select("check_in, check_out, guest_name, source")
        .eq("villa_id", villaId)
        .in("status", ["confirmed", "checked_in"])
        .lte("check_in", `${end}T23:59:59`)
        .gte("check_out", `${start}T00:00:00`);

      setBookings(data ?? []);
    }
    load();
  }, [villaId, month]);

  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const startPadding = getDay(startOfMonth(month));

  function getBookingForDay(day: Date) {
    const dateStr = format(day, "yyyy-MM-dd");
    return bookings.find((b) => {
      const ci = b.check_in.split("T")[0];
      const co = b.check_out.split("T")[0];
      return dateStr >= ci && dateStr <= co;
    });
  }

  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(addMonths(month, -1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&lt;</button>
        <h3 className="text-sm font-semibold">{format(month, "MMMM yyyy")}</h3>
        <button onClick={() => setMonth(addMonths(month, 1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&gt;</button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-xs text-gray-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startPadding }).map((_, i) => <div key={`p-${i}`} />)}
        {days.map((day) => {
          const booking = getBookingForDay(day);
          const bg = booking ? (sourceColors[booking.source] ?? "bg-gray-200") : "";
          const isToday = format(day, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd");

          return (
            <div
              key={day.toISOString()}
              className={`flex h-8 items-center justify-center rounded text-xs ${bg} ${isToday ? "ring-2 ring-blue-500" : ""}`}
              title={booking ? `${booking.guest_name} (${booking.source})` : undefined}
            >
              {day.getDate()}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        {Object.entries(sourceColors).map(([source, color]) => (
          <span key={source} className="flex items-center gap-1">
            <span className={`h-3 w-3 rounded ${color}`} />
            <span className="capitalize">{source}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
