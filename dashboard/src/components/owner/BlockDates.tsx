"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths } from "date-fns";

interface BlockDatesProps {
  villaId: string;
}

export function BlockDates({ villaId }: BlockDatesProps) {
  const supabase = createClient();
  const [month, setMonth] = useState(new Date());
  const [bookings, setBookings] = useState<Array<{ check_in: string; check_out: string; guest_name: string; source: string; status: string }>>([]);

  useEffect(() => {
    async function load() {
      const start = format(startOfMonth(month), "yyyy-MM-dd");
      const end = format(endOfMonth(month), "yyyy-MM-dd");

      const { data } = await supabase
        .from("bookings")
        .select("check_in, check_out, guest_name, source, status")
        .eq("villa_id", villaId)
        .lte("check_in", `${end}T23:59:59`)
        .gte("check_out", `${start}T00:00:00`)
        .order("check_in");

      setBookings(data ?? []);
    }
    load();
  }, [villaId, month]);

  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const startPad = getDay(startOfMonth(month));

  function getBookingForDay(day: Date) {
    const dateStr = format(day, "yyyy-MM-dd");
    return bookings.find((b) => dateStr >= b.check_in.split("T")[0] && dateStr <= b.check_out.split("T")[0]);
  }

  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => setMonth(addMonths(month, -1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&lt;</button>
        <h3 className="text-sm font-semibold">{format(month, "MMMM yyyy")}</h3>
        <button onClick={() => setMonth(addMonths(month, 1))} className="rounded px-2 py-1 text-sm hover:bg-gray-100">&gt;</button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-xs text-gray-400">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i}>{d}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startPad }).map((_, i) => <div key={`p-${i}`} />)}
        {days.map((day) => {
          const booking = getBookingForDay(day);
          const isBooked = !!booking;
          const isPast = day < new Date(new Date().toDateString());

          return (
            <div
              key={day.toISOString()}
              className={`flex h-8 items-center justify-center rounded text-xs ${
                isBooked ? "bg-blue-200 font-medium text-blue-800" : isPast ? "text-gray-300" : "text-gray-700 hover:bg-gray-100"
              }`}
              title={booking ? `${booking.guest_name} (${booking.source})` : undefined}
            >
              {day.getDate()}
            </div>
          );
        })}
      </div>

      {/* Upcoming bookings list */}
      <div className="mt-4 space-y-1">
        <h4 className="text-xs font-semibold text-gray-500 uppercase">Upcoming Bookings</h4>
        {bookings.filter((b) => new Date(b.check_out) >= new Date()).length === 0 ? (
          <p className="text-xs text-gray-400">No upcoming bookings this month</p>
        ) : (
          bookings
            .filter((b) => new Date(b.check_out) >= new Date())
            .map((b, i) => (
              <div key={i} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
                <span>{b.guest_name}</span>
                <span className="text-gray-500">
                  {format(new Date(b.check_in), "dd MMM")} — {format(new Date(b.check_out), "dd MMM")}
                </span>
              </div>
            ))
        )}
      </div>
    </div>
  );
}
