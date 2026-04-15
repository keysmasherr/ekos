/**
 * ORACLE AMC Due Date Checker.
 * Scans villa amenities for upcoming annual maintenance contract renewals.
 */

import { createClient } from "../_shared/supabase-client.ts";
import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

export interface AmcAlert {
  villaId: string;
  villaName: string;
  amenity: string;
  dueDate: string;
  daysUntilDue: number;
}

export async function checkAmcDueDates(supabase: SupabaseClient): Promise<AmcAlert[]> {
  const alerts: AmcAlert[] = [];
  const thirtyDaysLater = new Date(Date.now() + 30 * 86_400_000);

  const { data: villas } = await supabase
    .from("villas")
    .select("id, name, amenities, city_id")
    .eq("status", "active");

  if (!villas) return alerts;

  for (const villa of villas) {
    const amenities = (villa.amenities as Array<Record<string, unknown>>) ?? [];

    for (const amenity of amenities) {
      const amcDate = amenity.next_amc_date as string | undefined;
      if (!amcDate) continue;

      const dueDate = new Date(amcDate);
      if (isNaN(dueDate.getTime())) continue;

      const daysUntilDue = Math.ceil((dueDate.getTime() - Date.now()) / 86_400_000);

      if (daysUntilDue > 0 && daysUntilDue <= 30) {
        const alertItem: AmcAlert = {
          villaId: villa.id,
          villaName: villa.name,
          amenity: (amenity.name as string) ?? (amenity.type as string) ?? "Unknown amenity",
          dueDate: amcDate,
          daysUntilDue,
        };
        alerts.push(alertItem);

        // Alert city head
        const { data: city } = await supabase
          .from("cities")
          .select("city_head_id")
          .eq("id", villa.city_id)
          .maybeSingle();

        if (city?.city_head_id) {
          const { data: head } = await supabase
            .from("staff")
            .select("phone")
            .eq("id", city.city_head_id)
            .maybeSingle();

          if (head?.phone) {
            await sendText(
              head.phone,
              `🔧 AMC Renewal Due\nVilla: ${villa.name}\nAmenity: ${alertItem.amenity}\nDue: ${amcDate} (${daysUntilDue} days)\n\nPlease schedule renewal.`,
              "oracle",
              villa.id,
            );
          }
        }
      }
    }
  }

  if (alerts.length > 0) {
    log.info("ORACLE", "AMC alerts generated", { count: alerts.length });
  }

  return alerts;
}
