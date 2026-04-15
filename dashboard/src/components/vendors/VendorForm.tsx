"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/use-auth";
import { Modal } from "@/components/ui/modal";
import { MAINTENANCE_CATEGORIES } from "@/components/dashboard/constants";

interface VendorFormProps {
  open: boolean;
  onClose: () => void;
  vendor?: Record<string, unknown> | null;
  cities: Array<{ id: string; name: string }>;
  onSaved: () => void;
}

export function VendorForm({ open, onClose, vendor, cities, onSaved }: VendorFormProps) {
  const supabase = createClient();
  const { user } = useAuth();

  const [name, setName] = useState(vendor?.name as string ?? "");
  const [phone, setPhone] = useState(vendor?.phone as string ?? "");
  const [selectedCats, setSelectedCats] = useState<string[]>((vendor?.categories as string[]) ?? []);
  const [selectedCities, setSelectedCities] = useState<string[]>((vendor?.cities as string[]) ?? []);
  const [active, setActive] = useState(vendor?.active as boolean ?? true);
  const [submitting, setSubmitting] = useState(false);

  function toggleCategory(cat: string) {
    setSelectedCats((prev) => prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]);
  }

  function toggleCity(cityId: string) {
    setSelectedCities((prev) => prev.includes(cityId) ? prev.filter((c) => c !== cityId) : [...prev, cityId]);
  }

  async function handleSave() {
    if (!name) return;
    setSubmitting(true);

    const payload = { name, phone: phone || null, categories: selectedCats, cities: selectedCities, active, org_id: user?.orgId };

    if (vendor) {
      await supabase.from("vendors").update(payload).eq("id", vendor.id);
    } else {
      await supabase.from("vendors").insert(payload);
    }

    setSubmitting(false);
    onSaved();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={vendor ? "Edit Vendor" : "Add Vendor"}>
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium">Name *</label>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Phone</label>
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded border px-3 py-2 text-sm" placeholder="+91..." />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Categories</label>
          <div className="flex flex-wrap gap-1.5">
            {MAINTENANCE_CATEGORIES.map((cat) => (
              <button key={cat} onClick={() => toggleCategory(cat)} className={`rounded-full border px-2.5 py-0.5 text-xs capitalize ${selectedCats.includes(cat) ? "border-blue-500 bg-blue-50 text-blue-700" : "text-gray-500 hover:bg-gray-50"}`}>
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Cities Served</label>
          <div className="flex flex-wrap gap-1.5">
            {cities.map((city) => (
              <button key={city.id} onClick={() => toggleCity(city.id)} className={`rounded-full border px-2.5 py-0.5 text-xs ${selectedCities.includes(city.id) ? "border-green-500 bg-green-50 text-green-700" : "text-gray-500 hover:bg-gray-50"}`}>
                {city.name}
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="rounded" /><span className="text-sm">Active</span></label>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button onClick={handleSave} disabled={!name || submitting} className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {submitting ? "Saving..." : vendor ? "Update" : "Create"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
