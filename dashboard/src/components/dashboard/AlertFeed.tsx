"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { AlertTriangle, AlertCircle, Info, Check } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

interface AlertFeedProps {
  userId: string | null;
}

const severityIcon: Record<string, React.ReactNode> = {
  sla_breach: <AlertTriangle className="h-4 w-4 text-red-500" />,
  health_drop: <AlertTriangle className="h-4 w-4 text-orange-500" />,
  attendance: <AlertCircle className="h-4 w-4 text-yellow-500" />,
  default: <Info className="h-4 w-4 text-blue-500" />,
};

export function AlertFeed({ userId }: AlertFeedProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!userId) return;

    async function load() {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .limit(50);

      setNotifications(data ?? []);
      setLoading(false);
    }

    load();
  }, [userId]);

  async function acknowledge(id: string) {
    await supabase.from("notifications").update({ read: true }).eq("id", id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg border bg-white" />
        ))}
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="rounded-lg border bg-white p-6 text-center text-sm text-gray-400">
        No recent alerts
      </div>
    );
  }

  return (
    <div className="space-y-2 overflow-y-auto" style={{ maxHeight: 400 }}>
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`flex items-start gap-3 rounded-lg border bg-white p-3 transition-colors ${
            n.read ? "opacity-60" : "border-l-4 border-l-blue-500"
          }`}
        >
          <div className="mt-0.5">
            {severityIcon[n.type] ?? severityIcon.default}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800 truncate">{n.title}</p>
            {n.body && (
              <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{n.body}</p>
            )}
            <p className="mt-1 text-xs text-gray-400">
              {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
            </p>
          </div>
          {!n.read && (
            <button
              onClick={() => acknowledge(n.id)}
              className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-green-600"
              title="Acknowledge"
            >
              <Check className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
