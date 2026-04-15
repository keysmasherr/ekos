"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/ui/status-badge";
import { format, differenceInHours } from "date-fns";

interface PreCheckinStatusProps {
  villaId: string;
}

interface PreCheckinTask {
  id: string;
  status: string;
  completion_pct: number;
  checklist: Array<{ task: string; completed: boolean; photo_url?: string }>;
  booking: { guest_name: string; check_in: string; guest_count: number } | null;
}

export function PreCheckinStatus({ villaId }: PreCheckinStatusProps) {
  const supabase = createClient();
  const [tasks, setTasks] = useState<PreCheckinTask[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("pre_checkin_tasks")
        .select("id, status, completion_pct, checklist, bookings(guest_name, check_in, guest_count)")
        .eq("villa_id", villaId)
        .in("status", ["pending", "in_progress", "completed"])
        .order("created_at", { ascending: false })
        .limit(5);

      setTasks(
        (data ?? []).map((t) => ({
          id: t.id,
          status: t.status,
          completion_pct: Number(t.completion_pct),
          checklist: (t.checklist as PreCheckinTask["checklist"]) ?? [],
          booking: t.bookings as PreCheckinTask["booking"],
        })),
      );
    }
    load();
  }, [villaId]);

  if (tasks.length === 0) return null;

  return (
    <div className="rounded-lg border bg-white">
      <div className="border-b bg-gray-50 px-4 py-2">
        <h3 className="text-sm font-semibold text-gray-700">Pre-Checkin Tasks</h3>
      </div>
      <div className="divide-y">
        {tasks.map((task) => {
          const hoursUntilCheckin = task.booking?.check_in
            ? differenceInHours(new Date(task.booking.check_in), new Date())
            : null;

          const urgencyColor =
            task.completion_pct >= 100 ? "border-l-green-500"
            : hoursUntilCheckin !== null && hoursUntilCheckin < 6 && task.completion_pct < 100 ? "border-l-red-500"
            : task.completion_pct > 0 ? "border-l-yellow-500"
            : "border-l-gray-300";

          return (
            <div key={task.id} className={`border-l-4 ${urgencyColor}`}>
              <button
                onClick={() => setExpanded(expanded === task.id ? null : task.id)}
                className="flex w-full items-center justify-between px-4 py-2 text-left hover:bg-gray-50"
              >
                <div>
                  <span className="text-sm font-medium">{task.booking?.guest_name ?? "Guest"}</span>
                  <span className="ml-2 text-xs text-gray-500">
                    {task.booking?.check_in ? format(new Date(task.booking.check_in), "dd MMM, HH:mm") : "—"}
                    {task.booking?.guest_count ? ` (${task.booking.guest_count} guests)` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2 w-16 rounded-full bg-gray-200">
                    <div
                      className={`h-2 rounded-full ${task.completion_pct >= 100 ? "bg-green-500" : "bg-blue-500"}`}
                      style={{ width: `${task.completion_pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium">{task.completion_pct}%</span>
                  <StatusBadge status={task.status} />
                </div>
              </button>

              {expanded === task.id && (
                <div className="border-t bg-gray-50 px-4 py-2">
                  <div className="space-y-1">
                    {task.checklist.map((item, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <span className={item.completed ? "text-green-600" : "text-gray-400"}>
                          {item.completed ? "✓" : "○"}
                        </span>
                        <span className={item.completed ? "text-gray-600 line-through" : "text-gray-800"}>
                          {item.task}
                        </span>
                        {item.photo_url && (
                          <span className="text-blue-500">📷</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
