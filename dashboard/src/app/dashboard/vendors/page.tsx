"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VendorList } from "@/components/vendors/VendorList";
import { VendorForm } from "@/components/vendors/VendorForm";
import { CityFilter } from "@/components/ui/city-filter";
import { PlusCircle } from "lucide-react";

export default function VendorsPage() {
  const supabase = createClient();
  const router = useRouter();

  const [vendors, setVendors] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [showForm, setShowForm] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  async function load() {
    let query = supabase.from("vendors").select("*").order("rating", { ascending: false });
    if (activeFilter === "active") query = query.eq("active", true);
    if (activeFilter === "inactive") query = query.eq("active", false);

    const { data } = await query;
    let filtered = data ?? [];

    if (categoryFilter !== "all") {
      filtered = filtered.filter((v) => ((v.categories as string[]) ?? []).includes(categoryFilter));
    }

    setVendors(filtered);

    const { data: cityData } = await supabase.from("cities").select("id, name").order("name");
    setCities(cityData ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [categoryFilter, activeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Vendor Management</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          <PlusCircle className="h-4 w-4" /> Add Vendor
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          <option value="all">All Categories</option>
          {["electrical", "plumbing", "pool", "ac", "paint", "garden", "pest", "furniture", "cleaning", "appliances", "structural"].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)} className="rounded border px-3 py-1.5 text-sm">
          <option value="all">All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" /></div>
      ) : (
        <VendorList vendors={vendors as any} onRowClick={(v: any) => router.push(`/dashboard/vendors/${v.id}`)} />
      )}

      <VendorForm open={showForm} onClose={() => setShowForm(false)} cities={cities} onSaved={load} />
    </div>
  );
}
