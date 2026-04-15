"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/ui/modal";
import { format, addDays } from "date-fns";

interface ScheduleModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  villas: Array<{ id: string; name: string }>;
  onScheduled: () => void;
}

export function ScheduleModal({ open, onClose, orgId, villas, onScheduled }: ScheduleModalProps) {
  const supabase = createClient();
  const [villaId, setVillaId] = useState("");
  const [date, setDate] = useState(format(addDays(new Date(), 7), "yyyy-MM-dd"));
  const [suggestedDates, setSuggestedDates] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Auto-suggest available dates when villa changes
  useEffect(() => {
    if (!villaId) { setSuggestedDates([]); return; }

    async function findGaps() {
      const { data: bookings } = await supabase
        .from("bookings")
        .select("check_in, check_out")
        .eq("villa_id", villaId)
        .in("status", ["confirmed", "checked_in"])
        .gte("check_out", new Date().toISOString())
        .order("check_in");

      // Build set of booked dates
      const bookedDates = new Set<string>();
      for (const b of bookings ?? []) {
        let d = new Date(b.check_in);
        const end = new Date(b.check_out);
        while (d <= end) {
          bookedDates.add(format(d, "yyyy-MM-dd"));
          d = addDays(d, 1);
        }
      }

      // Find next 3 available dates within 60 days
      const available: string[] = [];
      for (let i = 1; i <= 60 && available.length < 3; i++) {
        const d = format(addDays(new Date(), i), "yyyy-MM-dd");
        if (!bookedDates.has(d)) {
          available.push(d);
        }
      }
      setSuggestedDates(available);
    }
    findGaps();
  }, [villaId]);

  async function handleSchedule() {
    if (!villaId || !date) return;
    setSubmitting(true);

    await supabase.from("operations_day").insert({
      org_id: orgId,
      villa_id: villaId,
      scheduled_date: date,
      status: "scheduled",
    });

    setSubmitting(false);
    onScheduled();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Schedule Operations Day">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Villa</label>
          <select value={villaId} onChange={(e) => setVillaId(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
            <option value="">Select villa...</option>
            {villas.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" />
        </div>

        {suggestedDates.length > 0 && (
          <div>
            <p className="mb-1 text-xs text-gray-500">Suggested dates (no bookings):</p>
            <div className="flex gap-2">
              {suggestedDates.map((d) => (
                <button key={d} onClick={() => setDate(d)} className={`rounded border px-3 py-1 text-xs ${date === d ? "border-blue-500 bg-blue-50 text-blue-700" : "text-gray-600 hover:bg-gray-50"}`}>
                  {format(new Date(d), "dd MMM")}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={handleSchedule} disabled={!villaId || !date || submitting} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {submitting ? "Scheduling..." : "Schedule"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
