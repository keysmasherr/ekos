const priorityColors: Record<string, string> = {
  P1: "bg-red-100 text-red-700 border-red-300",
  P2: "bg-orange-100 text-orange-700 border-orange-300",
  P3: "bg-yellow-100 text-yellow-700 border-yellow-300",
  P4: "bg-green-100 text-green-700 border-green-300",
};

const priorityLabels: Record<string, string> = {
  P1: "P1 - Critical",
  P2: "P2 - High",
  P3: "P3 - Medium",
  P4: "P4 - Low",
};

interface PriorityBadgeProps {
  priority: string;
  compact?: boolean;
  className?: string;
}

export function PriorityBadge({ priority, compact = false, className = "" }: PriorityBadgeProps) {
  const colors = priorityColors[priority] ?? "bg-gray-100 text-gray-600 border-gray-300";
  const label = compact ? priority : (priorityLabels[priority] ?? priority);

  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold ${colors} ${className}`}>
      {label}
    </span>
  );
}
