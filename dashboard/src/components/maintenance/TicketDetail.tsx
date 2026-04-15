"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { StatusBadge } from "@/components/ui/status-badge";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { X, Clock, User, MapPin, DollarSign } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

interface TicketDetailProps {
  ticketId: string;
  onClose: () => void;
  onUpdate: () => void;
}

export function TicketDetail({ ticketId, onClose, onUpdate }: TicketDetailProps) {
  const supabase = createClient();
  const [ticket, setTicket] = useState<Record<string, unknown> | null>(null);
  const [activities, setActivities] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("maintenance_tickets")
        .select(`
          *,
          villas(name),
          reporter:reported_by(name),
          assignee:assigned_to(name, phone),
          approver:approved_by(name),
          vendors(name, phone)
        `)
        .eq("id", ticketId)
        .single();

      setTicket(data);

      // Load related conversation logs as activity
      if (data?.source_message_id) {
        const { data: logs } = await supabase
          .from("conversation_logs")
          .select("content, created_at, direction")
          .eq("id", data.source_message_id);
        setActivities(logs ?? []);
      }

      setLoading(false);
    }
    load();
  }, [ticketId]);

  async function updateStatus(newStatus: string) {
    await supabase
      .from("maintenance_tickets")
      .update({ status: newStatus })
      .eq("id", ticketId);
    onUpdate();
  }

  async function approveTicket(approved: boolean) {
    await supabase
      .from("maintenance_tickets")
      .update({
        approval_status: approved ? "approved" : "rejected",
        status: approved ? "assigned" : "closed",
      })
      .eq("id", ticketId);
    onUpdate();
  }

  if (loading || !ticket) {
    return (
      <div className="fixed inset-y-0 right-0 z-40 w-full max-w-lg border-l bg-white shadow-xl">
        <div className="flex h-full items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
        </div>
      </div>
    );
  }

  const villa = ticket.villas as Record<string, unknown> | null;
  const reporter = ticket.reporter as Record<string, unknown> | null;
  const assignee = ticket.assignee as Record<string, unknown> | null;
  const isOverdue = ticket.sla_breached || (ticket.sla_deadline && new Date(ticket.sla_deadline as string) < new Date());
  const totalCost = Number(ticket.material_cost ?? 0) + Number(ticket.labor_cost ?? 0) + Number(ticket.vendor_cost ?? 0);

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-lg flex-col border-l bg-white shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm text-gray-500">#{String(ticket.id).substring(0, 8)}</span>
          <PriorityBadge priority={ticket.priority as string} />
          <StatusBadge status={ticket.status as string} />
        </div>
        <button onClick={onClose} className="rounded p-1 hover:bg-gray-100"><X className="h-5 w-5" /></button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* Title & Description */}
        <div>
          <h2 className="text-lg font-semibold">{(ticket.title as string) ?? "Untitled Ticket"}</h2>
          <p className="mt-1 text-sm text-gray-600">{ticket.description as string}</p>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <MapPin className="h-4 w-4" /> {(villa?.name as string) ?? "—"}
          </div>
          <div className="flex items-center gap-2 text-gray-500">
            <span className="capitalize">{ticket.category as string}</span>
          </div>
          <div className="flex items-center gap-2 text-gray-500">
            <User className="h-4 w-4" /> {(reporter?.name as string) ?? "Unknown"}
          </div>
          <div className="flex items-center gap-2 text-gray-500">
            <Clock className="h-4 w-4" />
            {format(new Date(ticket.created_at as string), "dd MMM yyyy HH:mm")}
          </div>
        </div>

        {/* SLA */}
        {ticket.sla_deadline && (
          <div className={`rounded-lg border p-3 ${isOverdue ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}`}>
            <p className="text-sm font-medium">{isOverdue ? "SLA Breached" : "SLA On Track"}</p>
            <p className="text-xs text-gray-600">
              Deadline: {format(new Date(ticket.sla_deadline as string), "dd MMM yyyy HH:mm")}
              {!isOverdue && ` (${formatDistanceToNow(new Date(ticket.sla_deadline as string))} left)`}
            </p>
            <p className="text-xs text-gray-500">Escalation Level: {ticket.escalation_level}</p>
          </div>
        )}

        {/* Assignment */}
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 text-sm font-semibold">Assignment</h3>
          <p className="text-sm">Assigned to: <span className="font-medium">{(assignee?.name as string) ?? "Unassigned"}</span></p>
          {ticket.vendor_id && (
            <p className="mt-1 text-sm text-gray-600">Vendor: {(ticket.vendors as Record<string, unknown>)?.name as string}</p>
          )}
        </div>

        {/* Cost */}
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <DollarSign className="h-4 w-4" /> Cost Breakdown
          </h3>
          <div className="grid grid-cols-2 gap-1 text-sm text-gray-600">
            <span>Material: ₹{Number(ticket.material_cost ?? 0).toLocaleString()}</span>
            <span>Labor: ₹{Number(ticket.labor_cost ?? 0).toLocaleString()}</span>
            <span>Vendor: ₹{Number(ticket.vendor_cost ?? 0).toLocaleString()}</span>
            <span className="font-semibold text-gray-800">Total: ₹{totalCost.toLocaleString()}</span>
          </div>
          <p className="mt-1 text-xs">
            Approval: <StatusBadge status={ticket.approval_status as string} />
          </p>
        </div>

        {/* Photos */}
        {(ticket.photos as unknown[])?.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Photos</h3>
            <div className="flex flex-wrap gap-2">
              {(ticket.photos as string[]).map((url, i) => (
                <img key={i} src={url} alt="" className="h-20 w-20 rounded border object-cover" />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex gap-2 border-t px-5 py-3">
        {ticket.status === "open" && (
          <button onClick={() => updateStatus("in_progress")} className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">Start Work</button>
        )}
        {ticket.status === "in_progress" && (
          <button onClick={() => updateStatus("resolved")} className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700">Mark Resolved</button>
        )}
        {ticket.approval_status === "pending" && (
          <>
            <button onClick={() => approveTicket(true)} className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700">Approve</button>
            <button onClick={() => approveTicket(false)} className="rounded bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700">Reject</button>
          </>
        )}
        {ticket.status === "resolved" && (
          <button onClick={() => updateStatus("closed")} className="rounded bg-gray-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700">Close Ticket</button>
        )}
      </div>
    </div>
  );
}
