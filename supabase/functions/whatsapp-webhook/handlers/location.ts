import { createClient } from "../../_shared/supabase-client.ts";
import { sendText } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

interface LocationPayload {
  latitude: number;
  longitude: number;
}

/**
 * Handles location messages from caretakers.
 * Used to pair GPS coordinates with a pending selfie for attendance,
 * or to verify/update a caretaker's location on demand.
 */
export async function handleLocation(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  orgId: string,
): Promise<{ action: string }> {
  const supabase = createClient();

  const location = (content.location ?? content) as LocationPayload;
  const { latitude, longitude } = location;

  if (!latitude || !longitude) {
    await sendText(phone, "Could not read location. Please try sharing again.", "webhook");
    return { action: "location_invalid" };
  }

  // Check if there's a pending attendance record today without GPS
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const { data: pendingAttendance } = await supabase
    .from("attendance")
    .select("id, villa_id, geo_verified")
    .eq("staff_id", staffId)
    .eq("date", today)
    .is("latitude", null)
    .maybeSingle();

  if (pendingAttendance) {
    // Pair this location with the pending attendance selfie
    // Geo-fence validation happens in the attendance handler
    const { handleAttendanceGeoVerification } = await import("./attendance.ts");
    await handleAttendanceGeoVerification(
      supabase,
      pendingAttendance.id,
      staffId,
      orgId,
      latitude,
      longitude,
      phone,
    );

    log.info("WEBHOOK", "Location paired with pending attendance", {
      staffId,
      attendanceId: pendingAttendance.id,
    });

    return { action: "location_paired_attendance" };
  }

  // No pending attendance — just acknowledge the location
  await sendText(phone, "Location received. No pending attendance to pair with.", "webhook");

  log.info("WEBHOOK", "Location received (no pending attendance)", {
    staffId,
    latitude,
    longitude,
  });

  return { action: "location_received" };
}
