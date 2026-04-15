/**
 * NEXUS Booking Sync Engine.
 * Fetches bookings from Ekostay Laravel API and upserts into EKOS.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface SyncResult {
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  conflicts: Array<{ villaId: string; villaName: string; bookings: string[] }>;
}

/**
 * Sync bookings from Laravel API.
 * Window: 7 days ago → 30 days ahead.
 */
export async function syncBookings(supabase: SupabaseClient): Promise<SyncResult> {
  const result: SyncResult = { fetched: 0, inserted: 0, updated: 0, skipped: 0, conflicts: [] };

  const baseUrl = Deno.env.get("LARAVEL_API_BASE_URL");
  const apiKey = Deno.env.get("LARAVEL_API_KEY");

  if (!baseUrl || !apiKey) {
    log.warn("NEXUS", "LARAVEL_API_BASE_URL or LARAVEL_API_KEY not set, skipping sync");
    return result;
  }

  const from = new Date(Date.now() - 7 * 86_400_000).toISOString().split("T")[0];
  const to = new Date(Date.now() + 30 * 86_400_000).toISOString().split("T")[0];

  // Build villa name→id lookup for matching
  const { data: villas } = await supabase
    .from("villas")
    .select("id, name")
    .eq("status", "active");

  const villaByName = new Map<string, string>();
  for (const v of villas ?? []) {
    villaByName.set(v.name.toLowerCase(), v.id);
  }

  // Get org_id
  const { data: org } = await supabase
    .from("organizations")
    .select("id")
    .limit(1)
    .single();

  const orgId = org?.id;
  if (!orgId) {
    log.error("NEXUS", "No organization found");
    return result;
  }

  // Fetch from Laravel API with pagination
  let page = 1;
  const perPage = 100;

  while (true) {
    let bookings: Array<Record<string, unknown>>;
    let hasMore = false;

    try {
      const url = `${baseUrl}/api/bookings?from=${from}&to=${to}&page=${page}&per_page=${perPage}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        log.error("NEXUS", `Laravel API error: ${res.status}`);
        break;
      }

      const data = await res.json();
      bookings = Array.isArray(data) ? data : (data.data ?? []);
      hasMore = !!(data.next_page_url);
      result.fetched += bookings.length;
    } catch (err) {
      log.error("NEXUS", err, { action: "fetch_bookings", page });
      break;
    }

    if (bookings.length === 0) break;

    for (const b of bookings) {
      const laravelId = String(b.id ?? "");
      if (!laravelId) {
        result.skipped++;
        continue;
      }

      // Resolve villa_id
      let villaId: string | null = null;

      // Try matching by stored laravel_booking_id → existing booking → villa_id
      const { data: existing } = await supabase
        .from("bookings")
        .select("id, villa_id")
        .eq("laravel_booking_id", laravelId)
        .maybeSingle();

      if (existing) {
        villaId = existing.villa_id;
      }

      // Try matching by villa name
      if (!villaId) {
        const villaName = String(b.villa_name ?? b.property_name ?? "").toLowerCase();
        villaId = villaByName.get(villaName) ?? null;
      }

      if (!villaId) {
        result.skipped++;
        continue;
      }

      // Map status
      const status = mapBookingStatus(String(b.status ?? "confirmed"), b);

      // Map source/channel
      let source = String(b.source ?? b.channel ?? "other").toLowerCase();
      if (!["airbnb", "booking", "mmt", "direct", "website", "other"].includes(source)) {
        source = "other";
      }

      const bookingData = {
        org_id: orgId,
        villa_id: villaId,
        guest_name: (b.guest_name as string) ?? null,
        guest_phone: normalizePhone(String(b.guest_phone ?? "")),
        check_in: b.check_in as string,
        check_out: b.check_out as string,
        source,
        status,
        total_amount: Number(b.amount ?? b.total_amount ?? 0),
        guest_count: Number(b.guest_count ?? b.guests ?? 1),
        special_requests: (b.special_requests as string) ?? null,
        laravel_booking_id: laravelId,
        synced_at: new Date().toISOString(),
      };

      if (existing) {
        // Update existing
        await supabase
          .from("bookings")
          .update(bookingData)
          .eq("id", existing.id);
        result.updated++;
      } else {
        // Insert new
        await supabase
          .from("bookings")
          .insert(bookingData);
        result.inserted++;
      }
    }

    if (!hasMore) break;
    page++;
  }

  // Conflict detection: overlapping bookings on same villa
  const conflicts = await detectConflicts(supabase);
  result.conflicts = conflicts;

  log.info("NEXUS", "Booking sync complete", {
    fetched: result.fetched,
    inserted: result.inserted,
    updated: result.updated,
    skipped: result.skipped,
    conflicts: conflicts.length,
  });

  return result;
}

function mapBookingStatus(
  laravelStatus: string,
  booking: Record<string, unknown>,
): string {
  const s = laravelStatus.toLowerCase();
  if (s === "cancelled" || s === "canceled") return "cancelled";
  if (s === "no_show" || s === "noshow") return "no_show";
  if (s === "checked_in" || s === "checkedin") return "checked_in";
  if (s === "checked_out" || s === "checkedout") return "checked_out";

  // Auto-detect from dates
  const now = Date.now();
  const checkIn = new Date(booking.check_in as string).getTime();
  const checkOut = new Date(booking.check_out as string).getTime();

  if (checkOut < now) return "checked_out";
  if (checkIn < now && checkOut > now) return "checked_in";
  return "confirmed";
}

function normalizePhone(phone: string): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  if (!cleaned) return null;
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("91") && cleaned.length === 12) return `+${cleaned}`;
  if (cleaned.length === 10) return `+91${cleaned}`;
  return `+${cleaned}`;
}

async function detectConflicts(supabase: SupabaseClient): Promise<SyncResult["conflicts"]> {
  const conflicts: SyncResult["conflicts"] = [];

  // Find overlapping confirmed bookings for same villa
  const { data: activeBookings } = await supabase
    .from("bookings")
    .select("id, villa_id, guest_name, check_in, check_out")
    .in("status", ["confirmed", "checked_in"])
    .gte("check_out", new Date().toISOString())
    .order("villa_id")
    .order("check_in");

  if (!activeBookings || activeBookings.length < 2) return conflicts;

  // Group by villa
  const byVilla = new Map<string, typeof activeBookings>();
  for (const b of activeBookings) {
    const list = byVilla.get(b.villa_id) ?? [];
    list.push(b);
    byVilla.set(b.villa_id, list);
  }

  for (const [villaId, bookings] of byVilla) {
    if (bookings.length < 2) continue;

    for (let i = 0; i < bookings.length - 1; i++) {
      const current = bookings[i];
      const next = bookings[i + 1];

      // Check overlap: current.check_out > next.check_in
      if (new Date(current.check_out) > new Date(next.check_in)) {
        // Get villa name
        const { data: villa } = await supabase
          .from("villas")
          .select("name")
          .eq("id", villaId)
          .maybeSingle();

        conflicts.push({
          villaId,
          villaName: villa?.name ?? "Unknown",
          bookings: [
            `${current.guest_name} (${current.check_in?.split("T")[0]} → ${current.check_out?.split("T")[0]})`,
            `${next.guest_name} (${next.check_in?.split("T")[0]} → ${next.check_out?.split("T")[0]})`,
          ],
        });
        break; // Only report first conflict per villa
      }
    }
  }

  return conflicts;
}
