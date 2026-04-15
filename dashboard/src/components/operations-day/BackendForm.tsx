"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface BackendFormProps {
  opsId: string;
  villaName: string;
  initialData: Record<string, unknown>;
  onComplete: () => void;
}

interface BackendSection {
  title: string;
  items: Array<{ label: string; key: string; type: "checkbox" | "text" | "date" }>;
}

const BACKEND_SECTIONS: BackendSection[] = [
  {
    title: "AMC Verification",
    items: [
      { label: "Pool maintenance AMC current", key: "pool_amc", type: "checkbox" },
      { label: "AC servicing AMC current", key: "ac_amc", type: "checkbox" },
      { label: "Pest control AMC current", key: "pest_amc", type: "checkbox" },
      { label: "Generator/Inverter AMC current", key: "gen_amc", type: "checkbox" },
      { label: "AMC notes", key: "amc_notes", type: "text" },
    ],
  },
  {
    title: "Vendor Coordination",
    items: [
      { label: "Pending vendor work resolved", key: "vendor_resolved", type: "checkbox" },
      { label: "Invoices collected", key: "invoices_collected", type: "checkbox" },
      { label: "Vendor notes", key: "vendor_notes", type: "text" },
    ],
  },
  {
    title: "Compliance Check",
    items: [
      { label: "Fire safety certificate valid", key: "fire_cert", type: "checkbox" },
      { label: "Water testing done", key: "water_test", type: "checkbox" },
      { label: "Property license/permit valid", key: "license_valid", type: "checkbox" },
      { label: "Next compliance date", key: "next_compliance", type: "date" },
      { label: "Compliance notes", key: "compliance_notes", type: "text" },
    ],
  },
  {
    title: "Financial Reconciliation",
    items: [
      { label: "Pending payments cleared", key: "payments_cleared", type: "checkbox" },
      { label: "Caretaker advance settled", key: "advance_settled", type: "checkbox" },
      { label: "Petty cash reconciled", key: "petty_cash", type: "checkbox" },
      { label: "Finance notes", key: "finance_notes", type: "text" },
    ],
  },
  {
    title: "Insurance Status",
    items: [
      { label: "Property insurance valid", key: "insurance_valid", type: "checkbox" },
      { label: "Insurance expiry date", key: "insurance_expiry", type: "date" },
      { label: "Insurance notes", key: "insurance_notes", type: "text" },
    ],
  },
];

export function BackendForm({ opsId, villaName, initialData, onComplete }: BackendFormProps) {
  const supabase = createClient();
  const [formData, setFormData] = useState<Record<string, unknown>>(initialData ?? {});
  const [saving, setSaving] = useState(false);

  function updateField(key: string, value: unknown) {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  const totalChecks = BACKEND_SECTIONS.flatMap((s) => s.items).filter((i) => i.type === "checkbox").length;
  const completedChecks = BACKEND_SECTIONS.flatMap((s) => s.items).filter((i) => i.type === "checkbox" && formData[i.key] === true).length;
  const completionPct = totalChecks > 0 ? Math.round((completedChecks / totalChecks) * 100) : 0;

  async function handleSave(markComplete: boolean) {
    setSaving(true);

    const update: Record<string, unknown> = { backend_form: formData };
    if (markComplete) {
      update.backend_completed = true;
    }

    // Check if both forms complete
    if (markComplete) {
      const { data: ops } = await supabase.from("operations_day").select("frontend_completed").eq("id", opsId).single();
      if (ops?.frontend_completed) {
        update.status = "completed";
      }
    }

    await supabase.from("operations_day").update(update).eq("id", opsId);
    setSaving(false);
    onComplete();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Office Backend Form</h2>
          <p className="text-xs text-gray-500">{villaName} &middot; {completionPct}% checked</p>
        </div>
        <div className="h-2 w-32 rounded-full bg-gray-200">
          <div className="h-2 rounded-full bg-purple-500" style={{ width: `${completionPct}%` }} />
        </div>
      </div>

      {BACKEND_SECTIONS.map((section) => (
        <div key={section.title} className="rounded-lg border bg-white">
          <div className="border-b bg-gray-50 px-4 py-2">
            <h3 className="text-sm font-semibold">{section.title}</h3>
          </div>
          <div className="space-y-2 p-4">
            {section.items.map((item) => (
              <div key={item.key} className="flex items-center gap-3">
                {item.type === "checkbox" && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={formData[item.key] === true} onChange={(e) => updateField(item.key, e.target.checked)} className="rounded" />
                    {item.label}
                  </label>
                )}
                {item.type === "text" && (
                  <div className="flex-1">
                    <label className="mb-0.5 block text-xs text-gray-500">{item.label}</label>
                    <input type="text" value={(formData[item.key] as string) ?? ""} onChange={(e) => updateField(item.key, e.target.value)} className="w-full rounded border px-2 py-1 text-sm" />
                  </div>
                )}
                {item.type === "date" && (
                  <div className="flex-1">
                    <label className="mb-0.5 block text-xs text-gray-500">{item.label}</label>
                    <input type="date" value={(formData[item.key] as string) ?? ""} onChange={(e) => updateField(item.key, e.target.value)} className="w-full rounded border px-2 py-1 text-sm" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="flex gap-3">
        <button onClick={() => handleSave(false)} disabled={saving} className="rounded border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">Save Draft</button>
        <button onClick={() => handleSave(true)} disabled={saving} className="rounded bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700">
          {saving ? "Saving..." : "Mark Complete"}
        </button>
      </div>
    </div>
  );
}
