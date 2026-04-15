import { createClient } from "../../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../../_shared/doubletick.ts";
import { ATTENDANCE } from "../../_shared/constants.ts";
import { distanceMeters } from "../../_shared/geo.ts";
import { log } from "../../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

/** Get the current IST hour */
function getISTHour(): number {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  ).getHours();
}

/** Get today's date in IST as YYYY-MM-DD */
function getTodayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/**
 * Handles image messages from caretakers during the attendance window.
 * Flow: time check → GPS extraction → selfie upload → geo-fence check → record attendance → penalties.
 */
export async function handleAttendance(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  orgId: string,
): Promise<{ action: string }> {
  const supabase = createClient();
  const today = getTodayIST();
  const istHour = getISTHour();

  // 1. Check if already marked today
  const { data: existingAttendance } = await supabase
    .from("attendance")
    .select("id, status, check_in_time")
    .eq("staff_id", staffId)
    .eq("date", today)
    .maybeSingle();

  if (existingAttendance) {
    // Check-out flow: if after 5 PM and already present, record check-out
    if (istHour >= 17 && !existingAttendance.check_in_time) {
      // Edge case handled below
    } else if (istHour >= 17) {
      await supabase
        .from("attendance")
        .update({ check_out_time: new Date().toISOString() })
        .eq("id", existingAttendance.id);

      await sendText(phone, "Check-out recorded. Good evening!", "attendance");
      return { action: "checkout_recorded" };
    } else {
      await sendText(phone, "Attendance already recorded for today. Have a good day!", "attendance");
      return { action: "already_marked" };
    }
  }

  // 2. Time window enforcement
  let status: "present" | "late" | "absent";
  if (istHour < ATTENDANCE.WINDOW_START_HOUR) {
    await sendText(phone, "Attendance window opens at 6 AM. Please try again later.", "attendance");
    return { action: "before_window" };
  } else if (istHour >= ATTENDANCE.LATE_CUTOFF_HOUR) {
    await sendText(phone, "Attendance window has closed (10 AM). You have been marked absent.", "attendance");
    status = "absent";
  } else if (istHour >= ATTENDANCE.WINDOW_END_HOUR) {
    status = "late";
  } else {
    status = "present";
  }

  // 3. Extract GPS from image metadata or content
  const gps = extractGPS(content);

  // 4. Download and upload selfie to Supabase Storage
  const selfieUrl = await uploadSelfie(supabase, content, staffId, today);

  // 5. Get caretaker's assigned villas
  const { data: assignments } = await supabase
    .from("villa_assignments")
    .select("villa_id, role, villas(id, name, latitude, longitude, geo_fence_radius_m)")
    .eq("staff_id", staffId)
    .is("assigned_until", null);

  if (!assignments || assignments.length === 0) {
    await sendText(phone, "You are not assigned to any villa. Contact your manager.", "attendance");
    return { action: "no_villa_assignment" };
  }

  // If no GPS, insert attendance without coordinates and ask for location
  if (!gps) {
    const { data: record } = await supabase
      .from("attendance")
      .insert({
        org_id: orgId,
        staff_id: staffId,
        villa_id: assignments[0].villa_id,
        date: today,
        check_in_time: new Date().toISOString(),
        selfie_url: selfieUrl,
        latitude: null,
        longitude: null,
        geo_verified: false,
        status,
      })
      .select("id")
      .single();

    await sendInteractiveButtons(
      phone,
      "📍 Location Required",
      "Selfie received! Please share your live location to verify attendance.",
      [{ id: "share_location", title: "Share Location" }],
      "attendance",
      assignments[0].villa_id,
    );

    log.info("WEBHOOK", "Attendance: selfie received, waiting for GPS", {
      staffId,
      attendanceId: record?.id,
    });

    return { action: "selfie_no_gps" };
  }

  // 6. Geo-fence validation against all assigned villas
  const { geoVerified, matchedVillaId, matchedVillaName, distanceToNearest } =
    validateGeoFence(gps, assignments);

  const villaId = matchedVillaId ?? assignments[0].villa_id;

  // 7. Insert attendance record
  const { data: attendanceRecord } = await supabase
    .from("attendance")
    .insert({
      org_id: orgId,
      staff_id: staffId,
      villa_id: villaId,
      date: today,
      check_in_time: new Date().toISOString(),
      selfie_url: selfieUrl,
      latitude: gps.latitude,
      longitude: gps.longitude,
      geo_verified: geoVerified,
      status,
    })
    .select("id")
    .single();

  // 8. Handle results based on status and geo verification
  if (status === "absent") {
    const fineId = await createPenalty(supabase, orgId, staffId, villaId, "attendance_absent");
    if (attendanceRecord && fineId) {
      await supabase
        .from("attendance")
        .update({ auto_fine_id: fineId })
        .eq("id", attendanceRecord.id);
    }
    await sendText(
      phone,
      "You have been marked absent (after 10 AM). A penalty has been applied. Contact your manager if this is an error.",
      "attendance",
      villaId,
    );
    return { action: "marked_absent_penalized" };
  }

  if (status === "late") {
    const fineId = await createPenalty(supabase, orgId, staffId, villaId, "attendance_late");
    if (attendanceRecord && fineId) {
      await supabase
        .from("attendance")
        .update({ auto_fine_id: fineId })
        .eq("id", attendanceRecord.id);
    }

    // Get the fine amount for the message
    const { data: rule } = await supabase
      .from("penalty_rules")
      .select("amount")
      .eq("org_id", orgId)
      .eq("trigger_event", "attendance_late")
      .eq("active", true)
      .maybeSingle();

    const fineAmount = rule?.amount ?? 0;
    await sendText(
      phone,
      `Late check-in recorded at ${matchedVillaName ?? "your villa"}. A fine of ₹${fineAmount} has been applied.${
        !geoVerified
          ? `\n⚠️ Location mismatch: you are ${Math.round(distanceToNearest)}m from the nearest assigned villa.`
          : ""
      }`,
      "attendance",
      villaId,
    );

    if (!geoVerified) {
      await alertManagerLocationMismatch(supabase, staffId, villaId, distanceToNearest);
    }

    return { action: "marked_late_penalized" };
  }

  // Present
  if (!geoVerified) {
    await sendText(
      phone,
      `Attendance recorded but ⚠️ location mismatch.\nYou are ${Math.round(distanceToNearest)}m from the nearest assigned villa.\nYour manager has been notified.`,
      "attendance",
      villaId,
    );
    await alertManagerLocationMismatch(supabase, staffId, villaId, distanceToNearest);
    return { action: "present_location_mismatch" };
  }

  // Present + geo-verified — success!
  await sendText(
    phone,
    `✅ Attendance recorded at ${matchedVillaName ?? "your villa"}. Good morning!`,
    "attendance",
    villaId,
  );

  log.info("WEBHOOK", "Attendance marked successfully", {
    staffId,
    villaId,
    status,
    geoVerified,
  });

  return { action: "present_verified" };
}

/**
 * Called by the location handler when GPS arrives after a selfie was submitted without it.
 * Completes the geo-verification for a pending attendance record.
 */
export async function handleAttendanceGeoVerification(
  supabase: SupabaseClient,
  attendanceId: string,
  staffId: string,
  orgId: string,
  latitude: number,
  longitude: number,
  phone: string,
): Promise<void> {
  // Get assigned villas for geo-fence check
  const { data: assignments } = await supabase
    .from("villa_assignments")
    .select("villa_id, villas(id, name, latitude, longitude, geo_fence_radius_m)")
    .eq("staff_id", staffId)
    .is("assigned_until", null);

  if (!assignments || assignments.length === 0) {
    await sendText(phone, "No villa assignment found for geo-verification.", "attendance");
    return;
  }

  const gps = { latitude, longitude };
  const { geoVerified, matchedVillaId, matchedVillaName, distanceToNearest } =
    validateGeoFence(gps, assignments);

  await supabase
    .from("attendance")
    .update({
      latitude,
      longitude,
      geo_verified: geoVerified,
      villa_id: matchedVillaId ?? assignments[0].villa_id,
    })
    .eq("id", attendanceId);

  if (geoVerified) {
    await sendText(
      phone,
      `✅ Location verified at ${matchedVillaName ?? "your villa"}. Attendance confirmed!`,
      "attendance",
      matchedVillaId,
    );
  } else {
    await sendText(
      phone,
      `⚠️ Location mismatch: you are ${Math.round(distanceToNearest)}m from the nearest assigned villa. Manager notified.`,
      "attendance",
    );
    await alertManagerLocationMismatch(
      supabase,
      staffId,
      matchedVillaId ?? assignments[0].villa_id,
      distanceToNearest,
    );
  }
}

// --- Internal helpers ---

interface GPS {
  latitude: number;
  longitude: number;
}

/** Try to extract GPS coordinates from image content/EXIF metadata */
function extractGPS(content: Record<string, unknown>): GPS | null {
  // DoubleTick may include location in the image payload
  if (content.latitude && content.longitude) {
    return {
      latitude: Number(content.latitude),
      longitude: Number(content.longitude),
    };
  }

  // Check nested location object
  const loc = content.location as Record<string, unknown> | undefined;
  if (loc?.latitude && loc?.longitude) {
    return {
      latitude: Number(loc.latitude),
      longitude: Number(loc.longitude),
    };
  }

  // Check image metadata / EXIF if provided by DoubleTick
  const metadata = content.metadata as Record<string, unknown> | undefined;
  if (metadata?.latitude && metadata?.longitude) {
    return {
      latitude: Number(metadata.latitude),
      longitude: Number(metadata.longitude),
    };
  }

  const exif = metadata?.exif as Record<string, unknown> | undefined;
  if (exif?.GPSLatitude && exif?.GPSLongitude) {
    return {
      latitude: Number(exif.GPSLatitude),
      longitude: Number(exif.GPSLongitude),
    };
  }

  return null;
}

/** Download image and upload to Supabase Storage */
async function uploadSelfie(
  supabase: SupabaseClient,
  content: Record<string, unknown>,
  staffId: string,
  date: string,
): Promise<string | null> {
  const imageUrl =
    (content.url as string) ??
    (content.mediaUrl as string) ??
    ((content.image as Record<string, unknown>)?.url as string) ??
    ((content.media as Record<string, unknown>)?.url as string) ??
    null;

  if (!imageUrl) return null;

  try {
    const res = await fetch(imageUrl);
    if (!res.ok) return null;

    const blob = await res.blob();
    const path = `${staffId}/${date}.jpg`;

    await supabase.storage
      .from("selfies")
      .upload(path, blob, {
        contentType: blob.type || "image/jpeg",
        upsert: true, // Overwrite if re-submitting same day
      });

    // Get public URL
    const { data: urlData } = supabase.storage
      .from("selfies")
      .getPublicUrl(path);

    return urlData?.publicUrl ?? path;
  } catch (err) {
    log.error("WEBHOOK", err, { action: "upload_selfie" });
    return null;
  }
}

interface VillaAssignment {
  villa_id: string;
  villas: {
    id: string;
    name: string;
    latitude: number | null;
    longitude: number | null;
    geo_fence_radius_m: number | null;
  } | null;
}

interface GeoResult {
  geoVerified: boolean;
  matchedVillaId: string | null;
  matchedVillaName: string | null;
  distanceToNearest: number;
}

/** Check GPS against all assigned villa geo-fences */
function validateGeoFence(
  gps: GPS,
  assignments: VillaAssignment[],
): GeoResult {
  let minDistance = Infinity;
  let matchedVillaId: string | null = null;
  let matchedVillaName: string | null = null;
  let geoVerified = false;

  for (const a of assignments) {
    const villa = a.villas;
    if (!villa?.latitude || !villa?.longitude) continue;

    const dist = distanceMeters(
      gps.latitude,
      gps.longitude,
      Number(villa.latitude),
      Number(villa.longitude),
    );

    if (dist < minDistance) {
      minDistance = dist;
      matchedVillaId = a.villa_id;
      matchedVillaName = villa.name;
    }

    const radius = villa.geo_fence_radius_m ?? ATTENDANCE.GEO_FENCE_DEFAULT_M;
    if (dist <= radius) {
      geoVerified = true;
      matchedVillaId = a.villa_id;
      matchedVillaName = villa.name;
      break; // Found a match, no need to check others
    }
  }

  return { geoVerified, matchedVillaId, matchedVillaName, distanceToNearest: minDistance };
}

/** Create an auto-generated penalty based on penalty_rules */
async function createPenalty(
  supabase: SupabaseClient,
  orgId: string,
  staffId: string,
  villaId: string,
  triggerEvent: "attendance_late" | "attendance_absent",
): Promise<string | null> {
  // Look up the applicable penalty rule
  const { data: rule } = await supabase
    .from("penalty_rules")
    .select("id, penalty_type, amount, auto_approve_threshold")
    .eq("org_id", orgId)
    .eq("trigger_event", triggerEvent)
    .eq("active", true)
    .maybeSingle();

  if (!rule) {
    log.warn("WEBHOOK", `No active penalty rule for ${triggerEvent}`, { orgId });
    return null;
  }

  // Auto-approve if amount is below threshold
  const autoApproved = rule.amount <= (rule.auto_approve_threshold ?? 500);

  const { data: penalty } = await supabase
    .from("penalties")
    .insert({
      org_id: orgId,
      staff_id: staffId,
      villa_id: villaId,
      rule_id: rule.id,
      type: rule.penalty_type,
      amount: rule.amount,
      reason: triggerEvent === "attendance_late"
        ? "Late attendance check-in"
        : "Absent — no attendance recorded",
      status: autoApproved ? "approved" : "pending",
      auto_generated: true,
    })
    .select("id")
    .single();

  log.info("WEBHOOK", "Penalty created", {
    penaltyId: penalty?.id,
    triggerEvent,
    amount: rule.amount,
    autoApproved,
  });

  return penalty?.id ?? null;
}

/** Alert the caretaker's manager about a location mismatch */
async function alertManagerLocationMismatch(
  supabase: SupabaseClient,
  staffId: string,
  villaId: string,
  distance: number,
): Promise<void> {
  // Find the caretaker's manager
  const { data: staff } = await supabase
    .from("staff")
    .select("name, reports_to")
    .eq("id", staffId)
    .maybeSingle();

  if (!staff?.reports_to) return;

  const { data: manager } = await supabase
    .from("staff")
    .select("phone, name")
    .eq("id", staff.reports_to)
    .maybeSingle();

  if (!manager?.phone) return;

  const { data: villa } = await supabase
    .from("villas")
    .select("name")
    .eq("id", villaId)
    .maybeSingle();

  await sendText(
    manager.phone,
    `⚠️ Location mismatch alert\n${staff.name} checked in ${Math.round(distance)}m away from ${
      villa?.name ?? "assigned villa"
    }. Please verify.`,
    "attendance",
    villaId,
  );
}
