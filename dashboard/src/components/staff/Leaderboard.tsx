"use client";

import { Trophy } from "lucide-react";

interface LeaderboardEntry {
  name: string;
  score: number;
  cityName: string | null;
  rank: number;
}

interface LeaderboardProps {
  title: string;
  entries: LeaderboardEntry[];
}

const rankColors = ["text-yellow-500", "text-gray-400", "text-amber-600"];

export function Leaderboard({ title, entries }: LeaderboardProps) {
  return (
    <div className="rounded-lg border bg-white p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700">
        <Trophy className="h-4 w-4 text-yellow-500" /> {title}
      </h3>

      {entries.length === 0 ? (
        <p className="text-sm text-gray-400">No data yet</p>
      ) : (
        <div className="space-y-2">
          {entries.map((e, i) => (
            <div key={i} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-gray-50">
              <span className={`text-lg font-bold ${rankColors[i] ?? "text-gray-300"}`}>
                #{e.rank}
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium">{e.name}</p>
                {e.cityName && <p className="text-xs text-gray-400">{e.cityName}</p>}
              </div>
              <span className="text-sm font-semibold">{e.score}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
