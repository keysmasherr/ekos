"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { TicketList } from "@/components/maintenance/TicketList";
import { TicketDetail } from "@/components/maintenance/TicketDetail";
import { CreateTicketModal } from "@/components/maintenance/CreateTicketModal";
import { StatCard } from "@/components/ui/stat-card";
import { CityFilter } from "@/components/ui/city-filter";
import { PlusCircle } from "lucide-react";

const STATUS_OPTIONS = ["all", "open", "assigned", "in_progress", "pending_approval", "resolved", "closed", "escalated"];
const PRIORITY_OPTIONS = ["all", "P1", "P2", "P3", "P4"];
const SLA_OPTIONS = ["all", "breached", "on_track"];

export default function MaintenancePage() {
  const { user } = useAuth();
  const supabase = createClient();

  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [villas, setVillas] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [slaFilter, setSlaFilter] = useState("all");

  // Metrics
  const [metrics, setMetrics] = useState({ open: 0, inProgress: 0, breached: 0, resolvedToday: 0 });

  const loadTickets = useCallback(async () => {
    let query = supabase
      .from("maintenance_tickets")
      .select("id, title, description, category, priority, status, sla_deadline, sla_breached, created_at, villa_id, villas(name, city_id), assignee:assigned_to(name)")
      .order("created_at", { ascending: false })
      .limit(200);

    if (statusFilter !== "all") query = query.eq("status", statusFilter);
    if (priorityFilter !== "all") query = query.eq("priority", priorityFilter);
    if (slaFilter === "breached") query = query.eq("sla_breached", true);
    if (slaFilter === "on_track") query = query.eq("sla_breached", false);

    const { data } = await query;

    let filtered = data ?? [];

    // City filter (client-side since it's a join field)
    if (cityFilter) {
      filtered = filtered.filter((t) => (t.villas as Record<string, unknown>)?.city_id === cityFilter);
    }

    const mapped = filtered.map((t) => ({
      ...t,
      villa_name: (t.villas as Record<string, unknown>)?.name ?? "—",
      assigned_name: (t.assignee as Record<string, unknown>)?.name ?? null,
    }));

    setTickets(mapped);
    setLoading(false);

    // Metrics
    const today = new Date().toISOString().split("T")[0];
    const { count: openCount } = await supabase.from("maintenance_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "assigned"]);
    const { count: ipCount } = await supabase.from("maintenance_tickets").select("id", { count: "exact", head: true }).eq("status", "in_progress");
    const { count: breachedCount } = await supabase.from("maintenance_tickets").select("id", { count: "exact", head: true }).eq("sla_breached", true).in("status", ["open", "assigned", "in_progress"]);
    const { count: resolvedCount } = await supabase.from("maintenance_tickets").select("id", { count: "exact", head: true }).in("status", ["resolved", "closed"]).gte("resolved_at", `${today}T00:00:00`);

    setMetrics({
      open: openCount ?? 0,
      inProgress: ipCount ?? 0,
      breached: breachedCount ?? 0,
      resolvedToday: resolvedCount ?? 0,
    });
  }, [statusFilter, priorityFilter, cityFilter, slaFilter]);

  useEffect(() => {
    loadTickets();

    // Load cities and villas for filters
    supabase.from("cities").select("id, name").order("name").then(({ data }) => setCities(data ?? []));
    supabase.from("villas").select("id, name").eq("status", "active").order("name").then(({ data }) => setVillas(data ?? []));
  }, [loadTickets]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Maintenance OS</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <PlusCircle className="h-4 w-4" /> Create Ticket
        </button>
      </div>

      {/* Metrics bar */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open" value={metrics.open} color="blue" />
        <StatCard label="In Progress" value={metrics.inProgress} color="yellow" />
        <StatCard label="SLA Breached" value={metrics.breached} color="red" />
        <StatCard label="Resolved Today" value={metrics.resolvedToday} color="green" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "all" ? "All Statuses" : s.replace(/_/g, " ")}</option>)}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          {PRIORITY_OPTIONS.map((p) => <option key={p} value={p}>{p === "all" ? "All Priorities" : p}</option>)}
        </select>
        <select value={slaFilter} onChange={(e) => setSlaFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          {SLA_OPTIONS.map((s) => <option key={s} value={s}>{s === "all" ? "All SLA" : s === "breached" ? "Breached" : "On Track"}</option>)}
        </select>
        <CityFilter cities={cities} selected={cityFilter} onChange={setCityFilter} />
      </div>

      {/* Ticket table */}
      {loading ? (
        <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>
      ) : (
        <TicketList tickets={tickets as any} onRowClick={(t: any) => setSelectedTicket(t.id)} />
      )}

      {/* Detail slide-out */}
      {selectedTicket && (
        <TicketDetail
          ticketId={selectedTicket}
          onClose={() => setSelectedTicket(null)}
          onUpdate={() => { setSelectedTicket(null); loadTickets(); }}
        />
      )}

      {/* Create modal */}
      <CreateTicketModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        orgId={user?.orgId ?? ""}
        villas={villas}
        onCreated={loadTickets}
      />
    </div>
  );
}
