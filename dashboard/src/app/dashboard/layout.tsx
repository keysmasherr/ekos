"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/hooks/use-auth";
import { useRealtimeAlerts } from "@/lib/hooks/use-realtime";
import { getMenuForRole } from "@/lib/auth/roles";
import { Sidebar } from "@/components/ui/sidebar";
import { Header } from "@/components/ui/header";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const { ticketCount, clearTicketCount } = useRealtimeAlerts();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-gray-500">Not authenticated. Redirecting...</p>
      </div>
    );
  }

  const menuItems = getMenuForRole(user.role);

  return (
    <div className="flex h-screen">
      <Sidebar
        menuItems={menuItems}
        userName={user.name}
        userRole={user.role}
        onSignOut={signOut}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Header
          title="EKOS Dashboard"
          ticketCount={ticketCount}
          onNotificationClick={clearTicketCount}
        />
        <main className="flex-1 overflow-y-auto bg-gray-50 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
