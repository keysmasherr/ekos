"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { Modal } from "@/components/ui/modal";

interface AuditFormProps {
  open: boolean;
  onClose: () => void;
  villas: Array<{ id: string; name: string; bedroom_count: number; inventory_template_id: string | null }>;
  onCompleted: () => void;
}

interface AuditItem {
  item: string;
  category: string;
  expected: number;
  actual_qty: number;
  condition: "good" | "worn" | "damaged";
}

export function AuditForm({ open, onClose, villas, onCompleted }: AuditFormProps) {
  const supabase = createClient();
  const { user } = useAuth();
  const [villaId, setVillaId] = useState("");
  const [items, setItems] = useState<AuditItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const selectedVilla = villas.find((v) => v.id === villaId);

  useEffect(() => {
    if (!villaId || !selectedVilla?.inventory_template_id) { setItems([]); return; }

    async function loadTemplate() {
      const { data: template } = await supabase
        .from("inventory_templates")
        .select("items")
        .eq("id", selectedVilla!.inventory_template_id!)
        .maybeSingle();

      const templateItems = (template?.items as Array<Record<string, unknown>>) ?? [];
      const bedrooms = selectedVilla!.bedroom_count ?? 1;

      setItems(templateItems.map((t) => {
        const baseQty = Number(t.min_qty ?? t.base_qty ?? 1);
        const multiplier = t.multiplier as string | undefined;
        const expected = multiplier === "bedroom_count" ? baseQty * bedrooms : baseQty;

        return {
          item: (t.item as string) ?? (t.name as string) ?? "",
          category: (t.category as string) ?? "",
          expected,
          actual_qty: expected, // Default to expected
          condition: "good" as const,
        };
      }));
    }
    loadTemplate();
  }, [villaId]);

  function updateItem(index: number, field: string, value: unknown) {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  async function handleSubmit() {
    if (!villaId || items.length === 0) return;
    setSubmitting(true);

    const discrepancies = items.filter((i) => i.actual_qty < i.expected).length;

    await supabase.from("inventory_audits").insert({
      org_id: user?.orgId,
      villa_id: villaId,
      audited_by: user?.staffId,
      date: new Date().toLocaleDateString("en-CA"),
      items: items.map((i) => ({ ...i, min_qty: i.expected })),
      discrepancy_count: discrepancies,
      type: "monthly_audit",
    });

    // Auto-create restock order for items below threshold
    const lowItems = items.filter((i) => i.actual_qty < i.expected);
    if (lowItems.length > 0) {
      await supabase.from("restock_orders").insert({
        org_id: user?.orgId,
        villa_id: villaId,
        items: lowItems.map((i) => ({
          item: i.item,
          needed: i.expected - i.actual_qty,
          category: i.category,
          status: "pending",
        })),
        status: "pending",
        ordered_by: user?.staffId,
      });
    }

    setSubmitting(false);
    onCompleted();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="New Inventory Audit" size="lg">
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Villa</label>
          <select value={villaId} onChange={(e) => setVillaId(e.target.value)} className="w-full rounded border px-3 py-2 text-sm">
            <option value="">Select villa...</option>
            {villas.filter((v) => v.inventory_template_id).map((v) => (
              <option key={v.id} value={v.id}>{v.name} ({v.bedroom_count} beds)</option>
            ))}
          </select>
        </div>

        {items.length > 0 && (
          <div className="max-h-96 overflow-y-auto rounded border">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 border-b bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 text-center">Expected</th>
                  <th className="px-3 py-2 text-center">Actual</th>
                  <th className="px-3 py-2">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item, i) => (
                  <tr key={i} className={item.actual_qty < item.expected ? "bg-red-50" : ""}>
                    <td className="px-3 py-1.5 text-sm">{item.item}</td>
                    <td className="px-3 py-1.5 text-center text-gray-500">{item.expected}</td>
                    <td className="px-3 py-1.5 text-center">
                      <input type="number" min={0} value={item.actual_qty} onChange={(e) => updateItem(i, "actual_qty", Number(e.target.value))} className="w-16 rounded border px-2 py-1 text-center text-sm" />
                    </td>
                    <td className="px-3 py-1.5">
                      <select value={item.condition} onChange={(e) => updateItem(i, "condition", e.target.value)} className="rounded border px-2 py-1 text-xs">
                        <option value="good">Good</option>
                        <option value="worn">Worn</option>
                        <option value="damaged">Damaged</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {items.length > 0 && (
          <p className="text-xs text-gray-500">
            Discrepancies: {items.filter((i) => i.actual_qty < i.expected).length} items below expected
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={handleSubmit} disabled={!villaId || items.length === 0 || submitting} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {submitting ? "Submitting..." : "Submit Audit"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
