import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import { sendText } from "../_shared/doubletick.ts";
import { syncBookings } from "./booking-sync.ts";
import { createPrecheckinTasks } from "./precheckin.ts";

/**
 * Agent NEXUS — Booking Sync Engine.
 *
 * Trigger: pg_cron every 30 minutes.
 *
 * Flow:
 * 1. Sync bookings from Laravel API (upsert)
 * 2. Create pre-checkin tasks for bookings arriving within 48 hours
 * 3. Alert managers about OTA booking conflicts
 */

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  const supabase = createClient();

  try {
    log.info("NEXUS", "Agent run started");

    // 1. Sync bookings
    const syncResult = await syncBookings(supabase);

    // 2. Create pre-checkin tasks
    const precheckinResult = await createPrecheckinTasks(supabase);

    // 3. Alert on conflicts
    if (syncResult.conflicts.length > 0) {
      for (const conflict of syncResult.conflicts) {
        // Find manager for this villa
        const { data: managerAssignment } = await supabase
          .from("villa_assignments")
          .select("staff(phone)")
          .eq("villa_id", conflict.villaId)
          .eq("role", "manager")
          .maybeSingle();

        const managerPhone = (managerAssignment?.staff as Record<string, unknown>)?.phone as string | undefined;

        if (managerPhone) {
          await sendText(
            managerPhone,
            `🚨 Booking Conflict: ${conflict.villaName}\n\n${conflict.bookings.join("\nvs.\n")}\n\nPlease resolve immediately on the OTA platform.`,
            "nexus",
            conflict.villaId,
          );
        }
      }

      log.warn("NEXUS", "Booking conflicts detected", {
        count: syncResult.conflicts.length,
      });
    }

    const totalProcessed = syncResult.inserted + syncResult.updated + precheckinResult.tasksCreated;

    const metadata = {
      sync: {
        fetched: syncResult.fetched,
        inserted: syncResult.inserted,
        updated: syncResult.updated,
        skipped: syncResult.skipped,
      },
      precheckin: {
        tasksCreated: precheckinResult.tasksCreated,
        notificationsSent: precheckinResult.notificationsSent,
      },
      conflicts: syncResult.conflicts.length,
    };

    log.info("NEXUS", "Agent run completed", {
      durationMs: Date.now() - startTime,
      ...metadata,
    });

    await supabase.from("agent_runs").insert({
      agent_name: "NEXUS",
      started_at: new Date(startTime).toISOString(),
      completed_at: new Date().toISOString(),
      status: "success",
      records_processed: totalProcessed,
      metadata,
    });

    return new Response(
      JSON.stringify({ ok: true, agent: "NEXUS", ...metadata }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("NEXUS", error);

    await supabase.from("agent_runs").insert({
      agent_name: "NEXUS",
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
