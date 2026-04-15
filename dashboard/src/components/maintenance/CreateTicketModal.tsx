"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/ui/modal";
import { MAINTENANCE_CATEGORIES } from "@/components/dashboard/constants";

interface CreateTicketModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  villas: Array<{ id: string; name: string }>;
  onCreated: () => void;
}

export function CreateTicketModal({ open, onClose, orgId, villas, onCreated }: CreateTicketModalProps) {
  const supabase = createClient();
  const [villaId, setVillaId] = useState("");
  const [category, setCategory] = useState("other");
  const [priority, setPriority] = useState("P3");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!villaId) return;
    setSubmitting(true);

    await supabase.from("maintenance_tickets").insert({
      org_id: orgId,
      villa_id: villaId,
      title: title || null,
      description,
      category,
      priority,
      status: "open",
      source: "dashboard",
    });

    setSubmitting(false);
    setTitle("");
    setDescription("");
    setVillaId("");
    onCreated();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Create Maintenance Ticket" size="md">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Villa *</label>
          <select value={villaId} onChange={(e) => setVillaId(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
            <option value="">Select villa...</option>
            {villas.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
              {MAINTENANCE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
              <option value="P1">P1 - Critical</option>
              <option value="P2">P2 - High</option>
              <option value="P3">P3 - Medium</option>
              <option value="P4">P4 - Low</option>
            </select>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" placeholder="Short description" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" rows={3} placeholder="Full details..." />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={handleSubmit} disabled={!villaId || submitting} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {submitting ? "Creating..." : "Create Ticket"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
