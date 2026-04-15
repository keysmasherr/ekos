"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { Modal } from "@/components/ui/modal";

interface DamageLogProps {
  open: boolean;
  onClose: () => void;
  villas: Array<{ id: string; name: string }>;
  onLogged: () => void;
}

const CAUSES = ["guest", "caretaker", "wear_and_tear", "unknown"];

export function DamageLog({ open, onClose, villas, onLogged }: DamageLogProps) {
  const supabase = createClient();
  const { user } = useAuth();
  const [villaId, setVillaId] = useState("");
  const [itemName, setItemName] = useState("");
  const [cause, setCause] = useState("unknown");
  const [estimatedCost, setEstimatedCost] = useState(0);
  const [notes, setNotes] = useState("");
  const [createPenalty, setCreatePenalty] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!villaId || !itemName) return;
    setSubmitting(true);

    // Log as a maintenance ticket with source
    await supabase.from("maintenance_tickets").insert({
      org_id: user?.orgId,
      villa_id: villaId,
      title: `Damage: ${itemName}`,
      description: `Damage report.\nItem: ${itemName}\nCause: ${cause}\nEstimated cost: ₹${estimatedCost}\n${notes ? `Notes: ${notes}` : ""}`,
      category: "furniture",
      priority: "P3",
      status: "open",
      source: "dashboard",
      material_cost: estimatedCost,
    });

    // Create penalty if caused by caretaker
    if (cause === "caretaker" && createPenalty) {
      // Get primary caretaker for this villa
      const { data: assignment } = await supabase
        .from("villa_assignments")
        .select("staff_id")
        .eq("villa_id", villaId)
        .eq("role", "primary_caretaker")
        .is("assigned_until", null)
        .maybeSingle();

      if (assignment?.staff_id) {
        await supabase.from("penalties").insert({
          org_id: user?.orgId,
          staff_id: assignment.staff_id,
          villa_id: villaId,
          type: "fine",
          amount: estimatedCost,
          reason: `Damage caused: ${itemName}`,
          status: "pending",
          auto_generated: false,
        });
      }
    }

    setSubmitting(false);
    setItemName("");
    setNotes("");
    setEstimatedCost(0);
    onLogged();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Log Damage Report">
      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Villa</label>
          <select value={villaId} onChange={(e) => setVillaId(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
            <option value="">Select villa...</option>
            {villas.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Item Name</label>
          <input type="text" value={itemName} onChange={(e) => setItemName(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" placeholder="e.g. Living room sofa" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium">Cause</label>
            <select value={cause} onChange={(e) => setCause(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
              {CAUSES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Estimated Cost (₹)</label>
            <input type="number" value={estimatedCost} onChange={(e) => setEstimatedCost(Number(e.target.value))} className="w-full rounded border px-3 py-2 text-sm" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Notes</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" rows={2} />
        </div>
        {cause === "caretaker" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={createPenalty} onChange={(e) => setCreatePenalty(e.target.checked)} className="rounded" />
            <span className="text-sm">Create penalty for primary caretaker (₹{estimatedCost})</span>
          </label>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={handleSubmit} disabled={!villaId || !itemName || submitting} className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50">
            {submitting ? "Logging..." : "Log Damage"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
