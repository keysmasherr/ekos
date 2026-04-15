import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title?: string;
  message?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({
  title = "No data yet",
  message = "There's nothing to show here right now.",
  icon,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-white px-6 py-12">
      <div className="mb-3 text-gray-300">
        {icon ?? <Inbox className="h-10 w-10" />}
      </div>
      <h3 className="mb-1 font-medium text-gray-700">{title}</h3>
      <p className="mb-4 text-sm text-gray-400">{message}</p>
      {action}
    </div>
  );
}
