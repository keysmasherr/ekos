/**
 * ORACLE Inventory Depletion Predictor.
 * Estimates when villa inventory will run out based on consumption rate and upcoming bookings.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface DepletionAlert {
  villaId: string;
  villaName: string;
  item: string;
  currentQty: number;
  estimatedDaysLeft: number;
  nextBookingIn: number | null;
}

export async function predictInventoryDepletion(supabase: SupabaseClient): Promise<DepletionAlert[]> {
  const alerts: DepletionAlert[] = [];

  const { data: villas } = await supabase
    .from("villas")
    .select("id, name, city_id")
    .eq("status", "active");

  if (!villas) return alerts;

  for (const villa of villas) {
    // Get the two most recent audits to compute consumption rate
    const { data: audits } = await supabase
      .from("inventory_audits")
      .select("items, date")
      .eq("villa_id", villa.id)
      .order("date", { ascending: false })
      .limit(2);

    if (!audits || audits.length < 1) continue;

    const latestItems = (audits[0].items as Array<Record<string, unknown>>) ?? [];

    // Compute consumption rate if we have 2 audits
    let consumptionRates = new Map<string, number>();
    if (audits.length === 2) {
      const olderItems = (audits[1].items as Array<Record<string, unknown>>) ?? [];
      const daysBetween = Math.max(
        1,
        (new Date(audits[0].date).getTime() - new Date(audits[1].date).getTime()) / 86_400_000,
      );

      const olderByName = new Map<string, number>();
      for (const item of olderItems) {
        const name = (item.item as string) ?? (item.name as string) ?? "";
        olderByName.set(name, Number(item.actual_qty ?? item.current ?? 0));
      }

      for (const item of latestItems) {
        const name = (item.item as string) ?? (item.name as string) ?? "";
        const current = Number(item.actual_qty ?? item.current ?? 0);
        const older = olderByName.get(name);
        if (older !== undefined && older > current) {
          const dailyRate = (older - current) / daysBetween;
          consumptionRates.set(name, dailyRate);
        }
      }
    }

    // Get next upcoming booking
    const { data: nextBooking } = await supabase
      .from("bookings")
      .select("check_in")
      .eq("villa_id", villa.id)
      .eq("status", "confirmed")
      .gte("check_in", new Date().toISOString())
      .order("check_in", { ascending: true })
      .limit(1)
      .maybeSingle();

    const nextBookingDays = nextBooking
      ? Math.ceil((new Date(nextBooking.check_in).getTime() - Date.now()) / 86_400_000)
      : null;

    // Check each item for depletion risk
    for (const item of latestItems) {
      const name = (item.item as string) ?? (item.name as string) ?? "";
      const current = Number(item.actual_qty ?? item.current ?? 0);
      const minQty = Number(item.min_qty ?? item.min_threshold ?? 0);

      // Already below minimum
      if (minQty > 0 && current < minQty) {
        alerts.push({
          villaId: villa.id,
          villaName: villa.name,
          item: name,
          currentQty: current,
          estimatedDaysLeft: 0,
          nextBookingIn: nextBookingDays,
        });
        continue;
      }

      // Predict depletion from consumption rate
      const rate = consumptionRates.get(name);
      if (rate && rate > 0) {
        const daysLeft = Math.floor(current / rate);

        // Flag if depletion before next audit (monthly) or next booking
        const flagThreshold = nextBookingDays ?? 30;
        if (daysLeft < flagThreshold) {
          alerts.push({
            villaId: villa.id,
            villaName: villa.name,
            item: name,
            currentQty: current,
            estimatedDaysLeft: daysLeft,
            nextBookingIn: nextBookingDays,
          });
        }
      }
    }
  }

  // Notify managers for critical depletions
  if (alerts.length > 0) {
    // Group by villa
    const byVilla = new Map<string, DepletionAlert[]>();
    for (const alert of alerts) {
      const list = byVilla.get(alert.villaId) ?? [];
      list.push(alert);
      byVilla.set(alert.villaId, list);
    }

    for (const [villaId, villaAlerts] of byVilla) {
      const { data: manager } = await supabase
        .from("villa_assignments")
        .select("staff(phone)")
        .eq("villa_id", villaId)
        .eq("role", "manager")
        .maybeSingle();

      const phone = (manager?.staff as Record<string, unknown>)?.phone as string | undefined;
      if (phone) {
        const itemList = villaAlerts
          .slice(0, 5)
          .map((a) => `  - ${a.item}: ${a.currentQty} left (~${a.estimatedDaysLeft}d)`)
          .join("\n");

        await sendText(
          phone,
          `📦 Inventory Alert: ${villaAlerts[0].villaName}\n\n${itemList}\n${villaAlerts.length > 5 ? `  +${villaAlerts.length - 5} more items\n` : ""}\nPlease arrange restocking.`,
          "oracle",
          villaId,
        );
      }
    }

    log.info("ORACLE", "Inventory depletion alerts", { count: alerts.length });
  }

  return alerts;
}
