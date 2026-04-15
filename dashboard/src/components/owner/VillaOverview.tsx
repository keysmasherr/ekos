"use client";

import { Heart, Calendar, Wrench, Star } from "lucide-react";

interface VillaOverviewProps {
  villa: {
    name: string;
    health_score: number;
    property_type: string;
    bedroom_count: number;
    status: string;
  };
  stats: {
    activeBookings: number;
    openTickets: number;
    monthlyRevenue: number;
    avgRating: number;
  };
}

export function VillaOverview({ villa, stats }: VillaOverviewProps) {
  const scoreColor = Number(villa.health_score) >= 70 ? "text-green-600 border-green-500"
    : Number(villa.health_score) >= 50 ? "text-yellow-600 border-yellow-500"
    : "text-red-600 border-red-500";

  return (
    <div className="rounded-lg border bg-white p-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold">{villa.name}</h2>
          <p className="text-sm capitalize text-gray-500">{villa.property_type} &middot; {villa.bedroom_count} bedrooms</p>
        </div>
        <div className={`flex h-16 w-16 items-center justify-center rounded-full border-4 ${scoreColor}`}>
          <span className="text-lg font-bold">{Math.round(Number(villa.health_score))}</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="text-center">
          <Calendar className="mx-auto h-5 w-5 text-blue-500" />
          <p className="mt-1 text-lg font-bold">{stats.activeBookings}</p>
          <p className="text-xs text-gray-500">Active Bookings</p>
        </div>
        <div className="text-center">
          <Wrench className="mx-auto h-5 w-5 text-orange-500" />
          <p className="mt-1 text-lg font-bold">{stats.openTickets}</p>
          <p className="text-xs text-gray-500">Open Tickets</p>
        </div>
        <div className="text-center">
          <Heart className="mx-auto h-5 w-5 text-green-500" />
          <p className="mt-1 text-lg font-bold">₹{stats.monthlyRevenue.toLocaleString()}</p>
          <p className="text-xs text-gray-500">Revenue MTD</p>
        </div>
        <div className="text-center">
          <Star className="mx-auto h-5 w-5 text-yellow-500" />
          <p className="mt-1 text-lg font-bold">{stats.avgRating > 0 ? `${stats.avgRating}/5` : "—"}</p>
          <p className="text-xs text-gray-500">Guest Rating</p>
        </div>
      </div>
    </div>
  );
}
