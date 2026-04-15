"use client";

import { PlusCircle, Trash2, GripVertical } from "lucide-react";

interface DynamicListBuilderProps {
  items: Array<Record<string, unknown>>;
  onChange: (items: Array<Record<string, unknown>>) => void;
  fields: Array<{
    key: string;
    label: string;
    type: "text" | "select" | "number" | "toggle";
    options?: Array<{ value: string; label: string }>;
    placeholder?: string;
  }>;
  addLabel?: string;
}

export function DynamicListBuilder({ items, onChange, fields, addLabel = "Add Item" }: DynamicListBuilderProps) {
  function addItem() {
    const newItem: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.type === "toggle") newItem[f.key] = false;
      else if (f.type === "number") newItem[f.key] = 0;
      else newItem[f.key] = "";
    }
    onChange([...items, newItem]);
  }

  function removeItem(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function updateItem(index: number, key: string, value: unknown) {
    const updated = [...items];
    updated[index] = { ...updated[index], [key]: value };
    onChange(updated);
  }

  function moveItem(from: number, to: number) {
    if (to < 0 || to >= items.length) return;
    const updated = [...items];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);
    onChange(updated);
  }

  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-2 rounded border bg-gray-50 p-2">
          <div className="flex flex-col gap-1 pt-1">
            <button onClick={() => moveItem(i, i - 1)} disabled={i === 0} className="rounded p-0.5 text-gray-400 hover:text-gray-600 disabled:opacity-30">
              <GripVertical className="h-3 w-3" />
            </button>
          </div>

          <div className="flex-1 grid grid-cols-1 gap-2 md:grid-cols-3">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="mb-0.5 block text-xs text-gray-500">{f.label}</label>
                {f.type === "text" && (
                  <input
                    type="text"
                    value={(item[f.key] as string) ?? ""}
                    onChange={(e) => updateItem(i, f.key, e.target.value)}
                    placeholder={f.placeholder}
                    className="w-full rounded border px-2 py-1 text-xs"
                  />
                )}
                {f.type === "number" && (
                  <input
                    type="number"
                    value={(item[f.key] as number) ?? 0}
                    onChange={(e) => updateItem(i, f.key, Number(e.target.value))}
                    className="w-full rounded border px-2 py-1 text-xs"
                  />
                )}
                {f.type === "select" && (
                  <select
                    value={(item[f.key] as string) ?? ""}
                    onChange={(e) => updateItem(i, f.key, e.target.value)}
                    className="w-full rounded border px-2 py-1 text-xs"
                  >
                    <option value="">Select...</option>
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                )}
                {f.type === "toggle" && (
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={item[f.key] as boolean}
                      onChange={(e) => updateItem(i, f.key, e.target.checked)}
                      className="rounded"
                    />
                    <span className="text-xs text-gray-600">Yes</span>
                  </label>
                )}
              </div>
            ))}
          </div>

          <button onClick={() => removeItem(i)} className="mt-4 rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}

      <button onClick={addItem} className="flex items-center gap-1.5 rounded border border-dashed px-3 py-2 text-xs text-gray-500 hover:bg-gray-50 hover:text-gray-700">
        <PlusCircle className="h-3.5 w-3.5" /> {addLabel}
      </button>
    </div>
  );
}
