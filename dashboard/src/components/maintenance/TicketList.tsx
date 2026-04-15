"use client";

import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { formatDistanceToNow } from "date-fns";

interface Ticket {
  id: string;
  title: string | null;
  description: string | null;
  villa_name: string;
  category: string | null;
  priority: string;
  status: string;
  assigned_name: string | null;
  sla_deadline: string | null;
  sla_breached: boolean;
  created_at: string;
}

interface TicketListProps {
  tickets: Ticket[];
  onRowClick: (ticket: Ticket) => void;
}

export function TicketList({ tickets, onRowClick }: TicketListProps) {
  const columns = [
    {
      key: "id",
      label: "ID",
      render: (row: Ticket) => (
        <span className="font-mono text-xs text-gray-500">#{row.id.substring(0, 8)}</span>
      ),
      className: "w-24",
    },
    {
      key: "villa_name",
      label: "Villa",
      sortable: true,
      render: (row: Ticket) => <span className="font-medium">{row.villa_name}</span>,
    },
    {
      key: "category",
      label: "Category",
      sortable: true,
      render: (row: Ticket) => (
        <span className="capitalize text-gray-600">{row.category ?? "—"}</span>
      ),
    },
    {
      key: "priority",
      label: "Priority",
      sortable: true,
      render: (row: Ticket) => <PriorityBadge priority={row.priority} compact />,
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (row: Ticket) => <StatusBadge status={row.status} />,
    },
    {
      key: "assigned_name",
      label: "Assigned To",
      render: (row: Ticket) => (
        <span className="text-gray-600">{row.assigned_name ?? "Unassigned"}</span>
      ),
    },
    {
      key: "sla_deadline",
      label: "SLA",
      sortable: true,
      render: (row: Ticket) => {
        if (!row.sla_deadline) return <span className="text-gray-400">—</span>;
        const isOverdue = row.sla_breached || new Date(row.sla_deadline) < new Date();
        return (
          <span className={isOverdue ? "font-medium text-red-600" : "text-gray-600"}>
            {isOverdue ? "Overdue" : formatDistanceToNow(new Date(row.sla_deadline), { addSuffix: false }) + " left"}
          </span>
        );
      },
    },
    {
      key: "created_at",
      label: "Created",
      sortable: true,
      render: (row: Ticket) => (
        <span className="text-xs text-gray-500">
          {formatDistanceToNow(new Date(row.created_at), { addSuffix: true })}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={tickets as any}
      pageSize={15}
      onRowClick={onRowClick as any}
      emptyMessage="No maintenance tickets found"
    />
  );
}
