"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface RealtimeEvent {
  type: "ticket" | "sla_breach" | "attendance";
  message: string;
  timestamp: string;
}

/**
 * Subscribe to realtime events for dashboard updates.
 */
export function useRealtimeAlerts() {
  const [events, setEvents] = useState<RealtimeEvent[]>([]);
  const [ticketCount, setTicketCount] = useState(0);
  const supabase = createClient();

  useEffect(() => {
    // New maintenance tickets
    const ticketChannel = supabase
      .channel("new-tickets")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "maintenance_tickets" },
        (payload) => {
          setTicketCount((c) => c + 1);
          setEvents((prev) => [
            {
              type: "ticket",
              message: `New ${payload.new.priority} ticket: ${payload.new.category ?? "general"}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.slice(0, 49),
          ]);
        },
      )
      .subscribe();

    // SLA breaches
    const slaChannel = supabase
      .channel("sla-breaches")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "maintenance_tickets",
          filter: "sla_breached=eq.true",
        },
        (payload) => {
          setEvents((prev) => [
            {
              type: "sla_breach",
              message: `SLA breached: ticket ${String(payload.new.id).substring(0, 8)}`,
              timestamp: new Date().toISOString(),
            },
            ...prev.slice(0, 49),
          ]);
        },
      )
      .subscribe();

    // Attendance updates
    const attendanceChannel = supabase
      .channel("attendance")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "attendance" },
        () => {
          setEvents((prev) => [
            {
              type: "attendance",
              message: "Attendance updated",
              timestamp: new Date().toISOString(),
            },
            ...prev.slice(0, 49),
          ]);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ticketChannel);
      supabase.removeChannel(slaChannel);
      supabase.removeChannel(attendanceChannel);
    };
  }, []);

  const clearTicketCount = () => setTicketCount(0);

  return { events, ticketCount, clearTicketCount };
}
