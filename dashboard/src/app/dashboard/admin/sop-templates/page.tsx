"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { DataTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { DynamicListBuilder } from "@/components/admin/DynamicListBuilder";
import { PlusCircle } from "lucide-react";

const PROPERTY_TYPES = ["villa", "cottage", "apartment", "farmhouse"];
const FREQUENCIES = ["daily", "weekly", "monthly"];
const ITEM_CATEGORIES = [
  { value: "cleaning", label: "Cleaning" }, { value: "maintenance", label: "Maintenance" },
  { value: "safety", label: "Safety" }, { value: "guest-prep", label: "Guest Prep" },
];

export default function SopTemplatesPage() {
  const supabase = createClient();
  const { user } = useAuth();
  const isFounder = user?.role === "founder";

  const [templates, setTemplates] = useState<Array<Record<string, unknown>>>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [name, setName] = useState("");
  const [propertyType, setPropertyType] = useState("villa");
  const [frequency, setFrequency] = useState("daily");
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [active, setActive] = useState(true);

  async function loadTemplates() {
    const { data } = await supabase.from("sop_templates").select("*").order("name");
    setTemplates(data ?? []);
  }

  useEffect(() => { loadTemplates(); }, []);

  function openEdit(tmpl: Record<string, unknown>) {
    setEditing(tmpl);
    setName(tmpl.name as string);
    setPropertyType(tmpl.property_type as string);
    setFrequency(tmpl.frequency as string);
    setItems((tmpl.items as Array<Record<string, unknown>>) ?? []);
    setActive(tmpl.active as boolean);
    setShowForm(true);
  }

  function openNew() {
    setEditing(null);
    setName("");
    setPropertyType("villa");
    setFrequency("daily");
    setItems([]);
    setActive(true);
    setShowForm(true);
  }

  async function handleSave() {
    const payload = { name, property_type: propertyType, frequency, items, active, org_id: user?.orgId };
    if (editing) {
      await supabase.from("sop_templates").update(payload).eq("id", editing.id);
    } else {
      await supabase.from("sop_templates").insert(payload);
    }
    setShowForm(false);
    loadTemplates();
  }

  const columns = [
    { key: "name", label: "Name", sortable: true },
    { key: "property_type", label: "Property Type", render: (r: Record<string, unknown>) => <span className="capitalize">{r.property_type as string}</span> },
    { key: "frequency", label: "Frequency", render: (r: Record<string, unknown>) => <span className="capitalize">{r.frequency as string}</span> },
    { key: "items", label: "Items", render: (r: Record<string, unknown>) => <span>{(r.items as unknown[])?.length ?? 0}</span> },
    { key: "active", label: "Active", render: (r: Record<string, unknown>) => <span className={r.active ? "text-green-600" : "text-gray-400"}>{r.active ? "Yes" : "No"}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">SOP Templates</h1>
        {isFounder && <button onClick={openNew} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"><PlusCircle className="h-4 w-4" /> Add Template</button>}
      </div>

      <DataTable columns={columns} data={templates as any} pageSize={20} onRowClick={isFounder ? (r: any) => openEdit(r) : undefined} />

      <Modal open={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit SOP Template" : "Create SOP Template"} size="lg">
        <div className="space-y-4">
          <div><label className="mb-1 block text-sm font-medium">Name</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-sm font-medium">Property Type</label><select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">{PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
            <div><label className="mb-1 block text-sm font-medium">Frequency</label><select value={frequency} onChange={(e) => setFrequency(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">{FREQUENCIES.map((f) => <option key={f} value={f}>{f}</option>)}</select></div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Checklist Items</label>
            <DynamicListBuilder
              items={items}
              onChange={setItems}
              fields={[
                { key: "task", label: "Task", type: "text", placeholder: "e.g. Clean all bathrooms" },
                { key: "category", label: "Category", type: "select", options: ITEM_CATEGORIES },
                { key: "photo_required", label: "Photo Required", type: "toggle" },
              ]}
              addLabel="Add Checklist Item"
            />
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span className="text-sm">Active</span></label>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setShowForm(false)} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
            <button onClick={handleSave} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">{editing ? "Update" : "Create"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
