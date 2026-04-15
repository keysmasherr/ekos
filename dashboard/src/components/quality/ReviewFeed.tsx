"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Star } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Review {
  id: string;
  villa_name: string;
  source: string;
  original_text: string;
  rating: number | null;
  sentiment: string;
  drafted_response: string | null;
  response_approved: boolean;
  created_at: string;
}

export function ReviewFeed() {
  const supabase = createClient();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [filter, setFilter] = useState<"all" | "positive" | "neutral" | "negative">("all");

  useEffect(() => {
    async function load() {
      let query = supabase
        .from("review_analysis")
        .select("id, original_text, rating, sentiment, drafted_response, response_approved, created_at, source, villa_id, villas(name)")
        .order("created_at", { ascending: false })
        .limit(50);

      if (filter !== "all") query = query.eq("sentiment", filter);
      const { data } = await query;

      setReviews(
        (data ?? []).map((r) => ({
          ...r,
          villa_name: (r.villas as Record<string, unknown>)?.name as string ?? "—",
        })) as Review[],
      );
    }
    load();
  }, [filter]);

  const sentimentEmoji = { positive: "🟢", neutral: "🟡", negative: "🔴" };

  return (
    <div className="space-y-3">
      {/* Filter tabs */}
      <div className="flex gap-1">
        {(["all", "positive", "neutral", "negative"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded px-3 py-1 text-xs font-medium capitalize ${filter === f ? "bg-blue-100 text-blue-700" : "text-gray-500 hover:bg-gray-100"}`}>
            {f === "all" ? "All" : `${sentimentEmoji[f]} ${f}`}
          </button>
        ))}
      </div>

      {/* Reviews */}
      {reviews.length === 0 ? (
        <div className="rounded-lg border bg-white p-6 text-center text-sm text-gray-400">No reviews found</div>
      ) : (
        <div className="space-y-2">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-lg border bg-white p-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <span>{sentimentEmoji[r.sentiment as keyof typeof sentimentEmoji] ?? "⚪"}</span>
                  <span className="text-sm font-medium">{r.villa_name}</span>
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500">{r.source}</span>
                </div>
                <div className="flex items-center gap-1">
                  {r.rating && (
                    <div className="flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                      <span className="text-xs font-medium">{r.rating}</span>
                    </div>
                  )}
                  <span className="text-xs text-gray-400">
                    {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-sm text-gray-700 line-clamp-2">{r.original_text}</p>
              {r.drafted_response && (
                <div className="mt-2 rounded bg-blue-50 px-2 py-1 text-xs text-blue-700">
                  <span className="font-medium">Drafted response: </span>
                  {r.drafted_response.substring(0, 100)}...
                  {r.response_approved ? <span className="ml-1 text-green-600">(Approved)</span> : <span className="ml-1 text-orange-500">(Pending)</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
