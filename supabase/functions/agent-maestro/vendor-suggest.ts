/**
 * MAESTRO Vendor Suggestion Engine.
 * Ranks vendors by rating, SLA compliance, and cost for a given category and city.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendInteractiveButtons } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface VendorSuggestion {
  vendorId: string;
  vendorName: string;
  vendorPhone: string | null;
  rating: number;
  slaCompliance: number;
  avgCost: number;
}

/**
 * Find and rank the best vendor for a category in a city.
 * Ranking: rating DESC, sla_compliance_pct DESC, avg_cost ASC.
 */
export async function suggestVendor(
  supabase: SupabaseClient,
  category: string,
  cityId: string,
): Promise<VendorSuggestion | null> {
  // Query vendors that serve this category in this city
  // categories and cities are JSONB arrays
  const { data: vendors } = await supabase
    .from("vendors")
    .select("id, name, phone, rating, sla_compliance_pct, avg_cost")
    .eq("active", true)
    .contains("categories", [category])
    .contains("cities", [cityId])
    .order("rating", { ascending: false })
    .order("sla_compliance_pct", { ascending: false })
    .order("avg_cost", { ascending: true })
    .limit(1);

  if (!vendors || vendors.length === 0) {
    // Fallback: try vendors that serve the category in any city
    const { data: fallbackVendors } = await supabase
      .from("vendors")
      .select("id, name, phone, rating, sla_compliance_pct, avg_cost")
      .eq("active", true)
      .contains("categories", [category])
      .order("rating", { ascending: false })
      .limit(1);

    if (!fallbackVendors || fallbackVendors.length === 0) {
      return null;
    }

    const v = fallbackVendors[0];
    return {
      vendorId: v.id,
      vendorName: v.name,
      vendorPhone: v.phone,
      rating: v.rating,
      slaCompliance: v.sla_compliance_pct,
      avgCost: v.avg_cost,
    };
  }

  const v = vendors[0];
  return {
    vendorId: v.id,
    vendorName: v.name,
    vendorPhone: v.phone,
    rating: v.rating,
    slaCompliance: v.sla_compliance_pct,
    avgCost: v.avg_cost,
  };
}

/**
 * Send a job offer to a vendor via WhatsApp with Accept/Decline buttons.
 */
export async function notifyVendor(
  vendor: VendorSuggestion,
  ticketId: string,
  villaName: string,
  category: string,
  description: string,
  priority: string,
): Promise<boolean> {
  if (!vendor.vendorPhone) {
    log.warn("MAESTRO", "Vendor has no phone number", { vendorId: vendor.vendorId });
    return false;
  }

  await sendInteractiveButtons(
    vendor.vendorPhone,
    `Job Request: ${category}`,
    `Villa: ${villaName}\nCategory: ${category}\nPriority: ${priority}\n\n${description?.substring(0, 200) ?? "No description"}`,
    [
      { id: `accept_vendor_${ticketId}`, title: "Accept Job" },
      { id: `decline_vendor_${ticketId}`, title: "Decline" },
    ],
    "maestro",
  );

  return true;
}
