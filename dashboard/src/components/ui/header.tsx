"use client";

import { Bell } from "lucide-react";
import { useState } from "react";

interface HeaderProps {
  title: string;
  ticketCount?: number;
  onNotificationClick?: () => void;
  children?: React.ReactNode;
}

export function Header({ title, ticketCount = 0, onNotificationClick, children }: HeaderProps) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b bg-white px-6">
      <h2 className="text-sm font-semibold text-gray-700 md:text-base">{title}</h2>

      <div className="flex items-center gap-3">
        {children}

        <button
          onClick={onNotificationClick}
          className="relative rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
        >
          <Bell className="h-5 w-5" />
          {ticketCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
              {ticketCount > 99 ? "99+" : ticketCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
