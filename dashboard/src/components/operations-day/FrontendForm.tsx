"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface FrontendFormProps {
  opsId: string;
  villaName: string;
  initialData: Record<string, unknown>;
  onComplete: () => void;
}

const SECTIONS = [
  {
    title: "Room-by-Room Inspection",
    items: ["Master Bedroom", "Bedroom 2", "Bedroom 3", "Living Room", "Kitchen", "Bathroom 1", "Bathroom 2", "Dining Area"],
  },
  {
    title: "Amenity Check",
    items: ["Pool", "AC Units", "Geyser/Water Heater", "TV/Entertainment", "WiFi Router", "Washing Machine", "Refrigerator", "Microwave"],
  },
  {
    title: "Structural Assessment",
    items: ["Walls & Paint", "Floors & Tiles", "Ceiling", "Roof/Terrace", "Plumbing Visible", "Electrical Visible", "Doors & Windows"],
  },
  {
    title: "Cleanliness",
    items: ["Deep Clean Verification", "Bathroom Sanitization", "Kitchen Hygiene", "Linen Freshness", "Dust-Free Surfaces"],
  },
  {
    title: "Garden & Outdoor",
    items: ["Pool Condition", "Garden & Landscaping", "Exterior Walls", "Parking Area", "Gate & Fencing"],
  },
];

interface InspectionItem {
  name: string;
  rating: number;
  notes: string;
}

export function FrontendForm({ opsId, villaName, initialData, onComplete }: FrontendFormProps) {
  const supabase = createClient();
  const [sections, setSections] = useState<Record<string, InspectionItem[]>>(() => {
    const existing = initialData as Record<string, InspectionItem[]> | undefined;
    if (existing && Object.keys(existing).length > 0) return existing;

    const initial: Record<string, InspectionItem[]> = {};
    for (const s of SECTIONS) {
      initial[s.title] = s.items.map((name) => ({ name, rating: 5, notes: "" }));
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);

  function updateItem(section: string, index: number, field: "rating" | "notes", value: unknown) {
    setSections((prev) => {
      const updated = { ...prev };
      updated[section] = [...updated[section]];
      updated[section][index] = { ...updated[section][index], [field]: value };
      return updated;
    });
  }

  const totalItems = SECTIONS.reduce((s, sec) => s + sec.items.length, 0);
  const ratedItems = Object.values(sections).flat().filter((item) => item.rating > 0).length;
  const completionPct = Math.round((ratedItems / totalItems) * 100);

  async function handleSave(markComplete: boolean) {
    setSaving(true);

    const update: Record<string, unknown> = { frontend_form: sections };
    if (markComplete) {
      update.frontend_completed = true;
      update.status = "in_progress";
    }

    await supabase.from("operations_day").update(update).eq("id", opsId);

    // Auto-generate tickets for items rated ≤2
    if (markComplete) {
      const { data: ops } = await supabase
        .from("operations_day")
        .select("villa_id, org_id")
        .eq("id", opsId)
        .single();

      const ticketIds: string[] = [];

      for (const [sectionName, items] of Object.entries(sections)) {
        for (const item of items) {
          if (item.rating <= 2) {
            const category = inferCategory(sectionName);
            const { data: ticket } = await supabase
              .from("maintenance_tickets")
              .insert({
                org_id: ops?.org_id,
                villa_id: ops?.villa_id,
                title: `Operations Day: ${item.name} rated ${item.rating}/5`,
                description: `Operations Day finding at ${villaName}.\n\n${sectionName}: ${item.name}\nRating: ${item.rating}/5\n${item.notes ? `Notes: ${item.notes}` : ""}`,
                category,
                priority: "P3",
                status: "open",
                source: "operations_day",
              })
              .select("id")
              .single();
            if (ticket) ticketIds.push(ticket.id);
          }
        }
      }

      if (ticketIds.length > 0) {
        await supabase
          .from("operations_day")
          .update({ follow_up_tickets: ticketIds })
          .eq("id", opsId);
      }
    }

    setSaving(false);
    onComplete();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Site Inspection Form</h2>
          <p className="text-xs text-gray-500">{villaName} &middot; {completionPct}% rated</p>
        </div>
        <div className="h-2 w-32 rounded-full bg-gray-200">
          <div className="h-2 rounded-full bg-blue-500" style={{ width: `${completionPct}%` }} />
        </div>
      </div>

      {SECTIONS.map((section) => (
        <div key={section.title} className="rounded-lg border bg-white">
          <div className="border-b bg-gray-50 px-4 py-2">
            <h3 className="text-sm font-semibold">{section.title}</h3>
          </div>
          <div className="divide-y">
            {(sections[section.title] ?? []).map((item, i) => (
              <div key={item.name} className="flex items-center gap-4 px-4 py-2">
                <span className="w-40 text-sm">{item.name}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      onClick={() => updateItem(section.title, i, "rating", r)}
                      className={`h-7 w-7 rounded text-xs font-medium ${
                        item.rating === r
                          ? r <= 2 ? "bg-red-500 text-white" : r <= 3 ? "bg-yellow-500 text-white" : "bg-green-500 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={item.notes}
                  onChange={(e) => updateItem(section.title, i, "notes", e.target.value)}
                  placeholder="Notes..."
                  className="flex-1 rounded border px-2 py-1 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="flex gap-3">
        <button onClick={() => handleSave(false)} disabled={saving} className="rounded border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
          Save Draft
        </button>
        <button onClick={() => handleSave(true)} disabled={saving} className="rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700">
          {saving ? "Saving..." : "Complete & Generate Tickets"}
        </button>
      </div>
    </div>
  );
}

function inferCategory(sectionName: string): string {
  if (sectionName.includes("Room") || sectionName.includes("Cleanliness")) return "cleaning";
  if (sectionName.includes("Amenity")) return "appliances";
  if (sectionName.includes("Structural")) return "structural";
  if (sectionName.includes("Garden")) return "garden";
  return "other";
}
