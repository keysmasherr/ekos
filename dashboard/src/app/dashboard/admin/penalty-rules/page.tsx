"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { DataTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { PlusCircle } from "lucide-react";

const TRIGGER_EVENTS = ["attendance_late", "attendance_absent", "sop_missed", "guest_complaint", "damage_caused", "custom"];
const PENALTY_TYPES = ["fine", "warning", "suspension"];

export default function PenaltyRulesPage() {
  const supabase = createClient();
  const { user } = useAuth();
  const isFounder = user?.role === "founder";

  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState({ name: "", trigger_event: "attendance_late", penalty_type: "fine", amount: 0, auto_approve_threshold: 500, condition: "{}", active: true });

  async function loadRules() {
    const { data } = await supabase.from("penalty_rules").select("*").order("trigger_event");
    setRules(data ?? []);
  }

  useEffect(() => { loadRules(); }, []);

  function openEdit(rule: Record<string, unknown>) {
    setEditing(rule);
    setForm({
      name: rule.name as string,
      trigger_event: rule.trigger_event as string,
      penalty_type: rule.penalty_type as string,
      amount: Number(rule.amount),
      auto_approve_threshold: Number(rule.auto_approve_threshold),
      condition: JSON.stringify(rule.condition ?? {}),
      active: rule.active as boolean,
    });
    setShowForm(true);
  }

  async function handleSave() {
    let conditionJson;
    try { conditionJson = JSON.parse(form.condition); } catch { conditionJson = {}; }

    const payload = { ...form, amount: form.amount, auto_approve_threshold: form.auto_approve_threshold, condition: conditionJson, org_id: user?.orgId };

    if (editing) {
      await supabase.from("penalty_rules").update(payload).eq("id", editing.id);
    } else {
      await supabase.from("penalty_rules").insert(payload);
    }

    setShowForm(false);
    setEditing(null);
    setForm({ name: "", trigger_event: "attendance_late", penalty_type: "fine", amount: 0, auto_approve_threshold: 500, condition: "{}", active: true });
    loadRules();
  }

  const columns = [
    { key: "name", label: "Name", sortable: true },
    { key: "trigger_event", label: "Trigger", render: (r: Record<string, unknown>) => <span className="capitalize text-sm">{(r.trigger_event as string).replace(/_/g, " ")}</span> },
    { key: "penalty_type", label: "Type", render: (r: Record<string, unknown>) => <span className={`capitalize text-sm font-medium ${r.penalty_type === "fine" ? "text-red-600" : "text-yellow-600"}`}>{r.penalty_type as string}</span> },
    { key: "amount", label: "Amount", render: (r: Record<string, unknown>) => <span className="font-mono">₹{Number(r.amount).toLocaleString()}</span> },
    { key: "auto_approve_threshold", label: "Auto-Approve ≤", render: (r: Record<string, unknown>) => <span className="font-mono text-xs">₹{Number(r.auto_approve_threshold).toLocaleString()}</span> },
    { key: "active", label: "Active", render: (r: Record<string, unknown>) => <span className={r.active ? "text-green-600" : "text-gray-400"}>{r.active ? "Yes" : "No"}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Penalty Rules</h1>
        {isFounder && (
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <PlusCircle className="h-4 w-4" /> Add Rule
          </button>
        )}
      </div>

      <DataTable columns={columns} data={rules as any} pageSize={20} onRowClick={isFounder ? (r: any) => openEdit(r) : undefined} />

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Penalty Rule" : "Create Penalty Rule"}>
        <div className="space-y-3">
          <div><label className="mb-1 block text-sm font-medium">Name</label><input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded border px-3 py-2 text-sm" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-sm font-medium">Trigger Event</label><select value={form.trigger_event} onChange={(e) => setForm({ ...form, trigger_event: e.target.value })} className="w-full rounded border px-3 py-2 text-sm">{TRIGGER_EVENTS.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}</select></div>
            <div><label className="mb-1 block text-sm font-medium">Type</label><select value={form.penalty_type} onChange={(e) => setForm({ ...form, penalty_type: e.target.value })} className="w-full rounded border px-3 py-2 text-sm">{PENALTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-sm font-medium">Amount (₹)</label><input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="w-full rounded border px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-sm font-medium">Auto-Approve ≤ (₹)</label><input type="number" value={form.auto_approve_threshold} onChange={(e) => setForm({ ...form, auto_approve_threshold: Number(e.target.value) })} className="w-full rounded border px-3 py-2 text-sm" /></div>
          </div>
          <div><label className="mb-1 block text-sm font-medium">Condition (JSON)</label><textarea value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="w-full rounded border px-3 py-2 text-sm font-mono" rows={2} /></div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /><span className="text-sm">Active</span></label>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setShowForm(false)} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
            <button onClick={handleSave} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">{editing ? "Update" : "Create"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
