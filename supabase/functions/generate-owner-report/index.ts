import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { sendText, sendDocument } from "../_shared/doubletick.ts";

/**
 * Generate and send monthly owner reports.
 *
 * Trigger: pg_cron at end of month, or on-demand via POST.
 * Input: { owner_id?: string } — if omitted, generates for all homeowners.
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    const body = await req.json().catch(() => ({}));
    const targetOwnerId = body.owner_id as string | undefined;

    log.info("OWNER-REPORT", "Generating reports", { targetOwnerId });

    // Get homeowners (all or specific)
    let query = supabase.from("homeowners").select("id, name, phone, email, communication_preference, org_id");
    if (targetOwnerId) query = query.eq("id", targetOwnerId);
    const { data: owners } = await query;

    if (!owners || owners.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: "No homeowners found" });
    }

    let sent = 0;

    for (const owner of owners) {
      // Get owner's villas
      const { data: villas } = await supabase
        .from("villas")
        .select("id, name, health_score")
        .eq("homeowner_id", owner.id)
        .eq("status", "active");

      if (!villas || villas.length === 0) continue;

      for (const villa of villas) {
        const report = await generateVillaReport(supabase, villa.id, villa.name);

        // Send via WhatsApp
        if (owner.phone && ["whatsapp", "both"].includes(owner.communication_preference ?? "whatsapp")) {
          const message = formatReportMessage(villa.name, report);
          await sendText(owner.phone, message, "owner-report", villa.id);
          sent++;
        }
      }
    }

    log.info("OWNER-REPORT", "Reports sent", { sent, durationMs: Date.now() - startTime });

    return jsonResponse({ ok: true, sent });
  } catch (error) {
    log.error("OWNER-REPORT", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

interface VillaReport {
  revenue: number;
  bookingCount: number;
  occupancyPct: number;
  avgRating: number;
  maintenanceSpend: number;
  healthScore: number;
  topIssues: string[];
}

async function generateVillaReport(
  supabase: ReturnType<typeof createClient>,
  villaId: string,
  villaName: string,
): Promise<VillaReport> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  // Revenue + bookings
  const { data: bookings } = await supabase
    .from("bookings")
    .select("total_amount, check_in, check_out")
    .eq("villa_id", villaId)
    .gte("check_in", monthStart)
    .lte("check_in", monthEnd)
    .not("status", "eq", "cancelled");

  const revenue = (bookings ?? []).reduce((s, b) => s + Number(b.total_amount ?? 0), 0);
  const bookingCount = bookings?.length ?? 0;

  // Occupancy: count booked nights this month
  let bookedNights = 0;
  for (const b of bookings ?? []) {
    const ci = new Date(Math.max(new Date(b.check_in).getTime(), new Date(monthStart).getTime()));
    const co = new Date(Math.min(new Date(b.check_out).getTime(), new Date(monthEnd).getTime()));
    bookedNights += Math.max(0, Math.ceil((co.getTime() - ci.getTime()) / 86_400_000));
  }
  const occupancyPct = Math.round((bookedNights / daysInMonth) * 100);

  // Guest rating
  const { data: reviews } = await supabase
    .from("review_analysis")
    .select("rating")
    .eq("villa_id", villaId)
    .gte("created_at", monthStart)
    .not("rating", "is", null);
  const avgRating = reviews && reviews.length > 0
    ? Math.round(reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length * 10) / 10
    : 0;

  // Maintenance spend
  const { data: tickets } = await supabase
    .from("maintenance_tickets")
    .select("material_cost, labor_cost, vendor_cost, category")
    .eq("villa_id", villaId)
    .gte("created_at", monthStart);
  const maintenanceSpend = (tickets ?? []).reduce(
    (s, t) => s + Number(t.material_cost ?? 0) + Number(t.labor_cost ?? 0) + Number(t.vendor_cost ?? 0), 0,
  );

  // Top issue categories
  const catCounts = new Map<string, number>();
  for (const t of tickets ?? []) {
    if (t.category) catCounts.set(t.category, (catCounts.get(t.category) ?? 0) + 1);
  }
  const topIssues = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);

  // Health score
  const { data: villa } = await supabase.from("villas").select("health_score").eq("id", villaId).maybeSingle();

  return {
    revenue,
    bookingCount,
    occupancyPct,
    avgRating,
    maintenanceSpend,
    healthScore: Number(villa?.health_score ?? 0),
    topIssues,
  };
}

function formatReportMessage(villaName: string, report: VillaReport): string {
  return `📊 Monthly Report: ${villaName}

💰 Revenue: ₹${report.revenue.toLocaleString()}
📅 Bookings: ${report.bookingCount}
🏠 Occupancy: ${report.occupancyPct}%
⭐ Guest Rating: ${report.avgRating > 0 ? `${report.avgRating}/5.0` : "No reviews"}
🔧 Maintenance: ₹${report.maintenanceSpend.toLocaleString()}
❤️ Health Score: ${report.healthScore}/100
${report.topIssues.length > 0 ? `\nTop issues: ${report.topIssues.join(", ")}` : ""}

Report by EKOS - Ekostay Operations`;
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
