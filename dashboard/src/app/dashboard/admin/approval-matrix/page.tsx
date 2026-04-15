"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { Modal } from "@/components/ui/modal";
import { PlusCircle, Pencil } from "lucide-react";

const APPROVAL_TYPES = ["maintenance_cost", "penalty", "leave", "vendor_payment"];
const APPROVER_ROLES = ["caretaker", "regional_manager", "city_head", "founder"];

export default function ApprovalMatrixPage() {
  const supabase = createClient();
  const { user } = useAuth();
  const isFounder = user?.role === "founder";

  const [entries, setEntries] = useState<Array<Record<string, unknown>>>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState({ approval_type: "maintenance_cost", min_amount: 0, max_amount: 500, approver_role: "caretaker", auto_approve: false });

  async function loadEntries() {
    const { data } = await supabase.from("approval_matrix").select("*").order("approval_type").order("min_amount");
    setEntries(data ?? []);
  }

  useEffect(() => { loadEntries(); }, []);

  function openEdit(entry: Record<string, unknown>) {
    setEditing(entry);
    setForm({
      approval_type: entry.approval_type as string,
      min_amount: Number(entry.min_amount),
      max_amount: Number(entry.max_amount ?? 0),
      approver_role: entry.approver_role as string,
      auto_approve: entry.auto_approve as boolean,
    });
    setShowForm(true);
  }

  function openNew() {
    setEditing(null);
    setForm({ approval_type: "maintenance_cost", min_amount: 0, max_amount: 500, approver_role: "caretaker", auto_approve: false });
    setShowForm(true);
  }

  async function handleSave() {
    const payload = { ...form, org_id: user?.orgId };
    if (editing) await supabase.from("approval_matrix").update(payload).eq("id", editing.id);
    else await supabase.from("approval_matrix").insert(payload);
    setShowForm(false);
    loadEntries();
  }

  async function handleDelete(id: string) {
    await supabase.from("approval_matrix").delete().eq("id", id);
    loadEntries();
  }

  // Group by approval type for display
  const grouped = APPROVAL_TYPES.map((type) => ({
    type,
    entries: entries.filter((e) => e.approval_type === type),
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Approval Matrix</h1>
        {isFounder && <button onClick={openNew} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"><PlusCircle className="h-4 w-4" /> Add Rule</button>}
      </div>

      {grouped.map((group) => (
        <div key={group.type} className="rounded-lg border bg-white overflow-hidden">
          <div className="border-b bg-gray-50 px-4 py-2">
            <h3 className="text-sm font-semibold capitalize">{group.type.replace(/_/g, " ")}</h3>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">Amount Range (₹)</th>
                <th className="px-4 py-2">Approver Role</th>
                <th className="px-4 py-2">Auto-Approve</th>
                {isFounder && <th className="px-4 py-2 w-20">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {group.entries.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-3 text-center text-gray-400">No rules defined</td></tr>
              ) : (
                group.entries.map((e) => (
                  <tr key={e.id as string} className="hover:bg-gray-50">
                    <td className="px-4 py-2 font-mono">
                      ₹{Number(e.min_amount).toLocaleString()} — {e.max_amount ? `₹${Number(e.max_amount).toLocaleString()}` : "No limit"}
                    </td>
                    <td className="px-4 py-2 capitalize">{(e.approver_role as string).replace(/_/g, " ")}</td>
                    <td className="px-4 py-2">{e.auto_approve ? <span className="text-green-600">Yes</span> : <span className="text-gray-400">No</span>}</td>
                    {isFounder && (
                      <td className="px-4 py-2">
                        <button onClick={() => openEdit(e)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-blue-600"><Pencil className="h-3.5 w-3.5" /></button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ))}

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Approval Rule" : "Create Approval Rule"}>
        <div className="space-y-3">
          <div><label className="mb-1 block text-sm font-medium">Approval Type</label><select value={form.approval_type} onChange={(e) => setForm({ ...form, approval_type: e.target.value })} className="w-full rounded border px-3 py-2 text-sm">{APPROVAL_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-sm font-medium">Min Amount (₹)</label><input type="number" value={form.min_amount} onChange={(e) => setForm({ ...form, min_amount: Number(e.target.value) })} className="w-full rounded border px-3 py-2 text-sm" /></div>
            <div><label className="mb-1 block text-sm font-medium">Max Amount (₹)</label><input type="number" value={form.max_amount} onChange={(e) => setForm({ ...form, max_amount: Number(e.target.value) })} className="w-full rounded border px-3 py-2 text-sm" placeholder="0 = no limit" /></div>
          </div>
          <div><label className="mb-1 block text-sm font-medium">Approver Role</label><select value={form.approver_role} onChange={(e) => setForm({ ...form, approver_role: e.target.value })} className="w-full rounded border px-3 py-2 text-sm">{APPROVER_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}</select></div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.auto_approve} onChange={(e) => setForm({ ...form, auto_approve: e.target.checked })} /><span className="text-sm">Auto-approve</span></label>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setShowForm(false)} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
            <button onClick={handleSave} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">{editing ? "Update" : "Create"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
