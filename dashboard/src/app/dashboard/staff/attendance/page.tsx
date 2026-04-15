"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatCard } from "@/components/ui/stat-card";
import { CityFilter } from "@/components/ui/city-filter";
import { StatusBadge } from "@/components/ui/status-badge";
import { sendText } from "@/lib/supabase/client";
import { UserCheck, UserX, Clock, CalendarOff } from "lucide-react";

export default function AttendanceDashboard() {
  const supabase = createClient();

  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [todayStats, setTodayStats] = useState({ total: 0, present: 0, late: 0, absent: 0, leave: 0 });
  const [absentStaff, setAbsentStaff] = useState<Array<{ id: string; name: string; phone: string; villa_name: string }>>([]);

  useEffect(() => {
    async function load() {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

      // Get all active caretakers
      let staffQuery = supabase
        .from("staff")
        .select("id, name, phone, city_id")
        .in("role", ["caretaker", "housekeeping", "maintenance_tech"])
        .eq("status", "active");

      if (cityFilter) staffQuery = staffQuery.eq("city_id", cityFilter);
      const { data: allStaff } = await staffQuery;

      // Get today's attendance
      const staffIds = (allStaff ?? []).map((s) => s.id);
      const { data: attendance } = await supabase
        .from("attendance")
        .select("staff_id, status")
        .eq("date", today)
        .in("staff_id", staffIds);

      const attendanceMap = new Map<string, string>();
      for (const a of attendance ?? []) attendanceMap.set(a.staff_id, a.status);

      let present = 0, late = 0, absent = 0, leave = 0;
      const absentList: typeof absentStaff = [];

      for (const s of allStaff ?? []) {
        const status = attendanceMap.get(s.id);
        if (status === "present") present++;
        else if (status === "late") late++;
        else if (status === "leave_approved") leave++;
        else if (status === "absent") {
          absent++;
          absentList.push({ id: s.id, name: s.name, phone: s.phone ?? "", villa_name: "" });
        } else {
          // No attendance record = absent
          absent++;
          absentList.push({ id: s.id, name: s.name, phone: s.phone ?? "", villa_name: "" });
        }
      }

      setTodayStats({ total: allStaff?.length ?? 0, present, late, absent, leave });
      setAbsentStaff(absentList);

      const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
      setCities(cityData ?? []);
    }
    load();
  }, [cityFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Attendance Dashboard</h1>
        <CityFilter cities={cities} selected={cityFilter} onChange={setCityFilter} />
      </div>

      {/* Today's stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Total Staff" value={todayStats.total} color="blue" icon={<UserCheck className="h-5 w-5" />} />
        <StatCard label="Present" value={todayStats.present} color="green" icon={<UserCheck className="h-5 w-5" />} />
        <StatCard label="Late" value={todayStats.late} color="yellow" icon={<Clock className="h-5 w-5" />} />
        <StatCard label="Absent" value={todayStats.absent} color="red" icon={<UserX className="h-5 w-5" />} />
        <StatCard label="On Leave" value={todayStats.leave} color="gray" icon={<CalendarOff className="h-5 w-5" />} />
      </div>

      {/* Absent staff list */}
      {absentStaff.length > 0 && (
        <div className="rounded-lg border bg-white p-4">
          <h3 className="mb-3 text-sm font-semibold text-gray-700">Absent Staff Today</h3>
          <div className="space-y-2">
            {absentStaff.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded border px-3 py-2">
                <div>
                  <span className="text-sm font-medium">{s.name}</span>
                  <span className="ml-2 text-xs text-gray-400">{s.phone}</span>
                </div>
                <StatusBadge status="absent" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
