import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { sendText } from "../_shared/doubletick.ts";

/**
 * Review Sync — Rannkly OTA Review Fetcher.
 *
 * Trigger: pg_cron every 6 hours.
 *
 * Flow:
 * 1. Fetch new reviews from Rannkly API
 * 2. Map to villas by OTA listing ID
 * 3. Store raw review
 * 4. Call SCRIBE for analysis (via agent-scribe Edge Function)
 * 5. Auto-create tickets for negatives
 */

const SUPABASE_URL = () => Deno.env.get("SUPABASE_URL")!;
const SUPABASE_KEY = () => Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("REVIEW-SYNC", "Starting review sync");

    const rannklyUrl = Deno.env.get("RANNKLY_API_KEY") ? "https://api.rannkly.com" : "";
    const rannklyKey = Deno.env.get("RANNKLY_API_KEY");

    if (!rannklyUrl || !rannklyKey) {
      log.warn("REVIEW-SYNC", "RANNKLY_API_KEY not set, skipping");
      return jsonResponse({ ok: true, synced: 0, reason: "no_api_key" });
    }

    // Get last sync timestamp
    const { data: lastRun } = await supabase
      .from("agent_runs")
      .select("completed_at")
      .eq("agent_name", "REVIEW-SYNC")
      .eq("status", "success")
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const since = lastRun?.completed_at ?? new Date(Date.now() - 6 * 3_600_000).toISOString();

    // Build OTA listing → villa mapping
    const { data: villas } = await supabase
      .from("villas")
      .select("id, name, ota_listing_ids, org_id")
      .eq("status", "active");

    const otaMap = new Map<string, { villaId: string; villaName: string; orgId: string }>();
    for (const v of villas ?? []) {
      const listings = (v.ota_listing_ids as Record<string, string>) ?? {};
      for (const [_platform, listingId] of Object.entries(listings)) {
        if (listingId) {
          otaMap.set(listingId, { villaId: v.id, villaName: v.name, orgId: v.org_id });
        }
      }
    }

    // Fetch from Rannkly
    let reviews: Array<Record<string, unknown>> = [];
    try {
      const res = await fetch(`${rannklyUrl}/api/reviews?since=${since}`, {
        headers: { Authorization: `Bearer ${rannklyKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(30_000),
      });

      if (res.ok) {
        const data = await res.json();
        reviews = Array.isArray(data) ? data : (data.reviews ?? data.data ?? []);
      } else {
        log.warn("REVIEW-SYNC", `Rannkly API returned ${res.status}`);
      }
    } catch (err) {
      log.error("REVIEW-SYNC", err, { action: "fetch_rannkly" });
    }

    let synced = 0;
    let ticketsCreated = 0;

    for (const review of reviews) {
      const listingId = String(review.listing_id ?? review.property_id ?? "");
      const villa = otaMap.get(listingId);
      if (!villa) continue;

      const reviewText = String(review.text ?? review.review ?? review.content ?? "");
      const rating = Number(review.rating ?? review.stars ?? 0);
      const source = String(review.platform ?? review.source ?? "other").toLowerCase();

      // Map source to our enum
      const mappedSource = ["airbnb", "booking", "mmt", "google"].includes(source)
        ? source : "other";

      // Call SCRIBE for analysis
      try {
        const scribeRes = await fetch(`${SUPABASE_URL()}/functions/v1/agent-scribe`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${SUPABASE_KEY()}`,
          },
          body: JSON.stringify({
            text: reviewText,
            source: "ota_review",
            villa_id: villa.villaId,
            org_id: villa.orgId,
            phone: "",
            message_id: "",
          }),
        });

        if (scribeRes.ok) {
          const result = await scribeRes.json();
          if (result.action?.ticketCreated) ticketsCreated++;
        }
      } catch {
        // SCRIBE call failed — still store the review directly
        await supabase.from("review_analysis").insert({
          org_id: villa.orgId,
          villa_id: villa.villaId,
          source: mappedSource,
          original_text: reviewText,
          rating,
          sentiment: rating >= 4 ? "positive" : rating >= 3 ? "neutral" : "negative",
          categories: [],
          action_items: [],
        });
      }

      synced++;
    }

    // Also trigger post-checkout surveys for guests who checked out today
    const surveysSent = await sendPostCheckoutSurveys(supabase);

    const metadata = { synced, ticketsCreated, surveysSent, reviewsFetched: reviews.length };

    log.info("REVIEW-SYNC", "Sync completed", { durationMs: Date.now() - startTime, ...metadata });

    await supabase.from("agent_runs").insert({
      agent_name: "REVIEW-SYNC",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: synced,
      metadata,
    });

    return jsonResponse({ ok: true, ...metadata });
  } catch (error) {
    log.error("REVIEW-SYNC", error);

    await supabase.from("agent_runs").insert({
      agent_name: "REVIEW-SYNC",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "error",
      errors: { message: (error as Error).message },
    });

    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/**
 * Send post-checkout feedback survey to guests who checked out today.
 */
async function sendPostCheckoutSurveys(
  supabase: ReturnType<typeof createClient>,
): Promise<number> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const { data: checkouts } = await supabase
    .from("bookings")
    .select("id, guest_name, guest_phone, villa_id, villas(name), org_id")
    .eq("status", "checked_out")
    .gte("check_out", `${today}T00:00:00`)
    .lte("check_out", `${today}T23:59:59`)
    .not("guest_phone", "is", null);

  let sent = 0;
  for (const b of checkouts ?? []) {
    if (!b.guest_phone) continue;

    const villaName = (b.villas as Record<string, unknown>)?.name as string ?? "your villa";

    await sendText(
      b.guest_phone,
      `Thank you for staying at ${villaName}! We hope you had a wonderful time.\n\nWe'd love your feedback. How was your experience?\n\nPlease rate from 1 to 5 (1=Poor, 5=Excellent) and share any comments.`,
      "review-sync",
      b.villa_id,
    );

    sent++;
  }

  return sent;
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
