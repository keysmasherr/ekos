/**
 * Pre-Checkin WhatsApp Handler.
 * Processes caretaker photo submissions for pre-checkin checklists,
 * and handles post-checkin guest feedback responses.
 */

import { createClient } from "../../_shared/supabase-client.ts";
import { sendText, sendInteractiveButtons } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

type SupabaseClient = ReturnType<typeof createClient>;

/**
 * Handle photo submission from caretaker for pre-checkin checklist.
 * Called when a caretaker sends an image outside the attendance window.
 */
export async function handlePrecheckinPhoto(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  _orgId: string,
): Promise<{ action: string }> {
  const supabase = createClient();

  // Find active pre-checkin task for this staff member
  const { data: task } = await supabase
    .from("pre_checkin_tasks")
    .select("id, checklist, completion_pct, villa_id, booking_id")
    .eq("assigned_to", staffId)
    .in("status", ["pending", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!task) {
    return { action: "no_precheckin_task" };
  }

  const checklist = (task.checklist as Array<Record<string, unknown>>) ?? [];

  // Find the next incomplete item
  const nextIncompleteIdx = checklist.findIndex((item) => !item.completed);
  if (nextIncompleteIdx === -1) {
    await sendText(phone, "All checklist items are already completed! Great job.", "precheckin", task.villa_id);
    return { action: "checklist_already_complete" };
  }

  // Upload the photo
  const imageUrl = extractImageUrl(content);
  let storedUrl = imageUrl;

  if (imageUrl) {
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const path = `precheckin/${task.id}/${nextIncompleteIdx}_${Date.now()}.jpg`;

      await supabase.storage
        .from("inspection-photos")
        .upload(path, blob, { contentType: blob.type || "image/jpeg", upsert: true });

      const { data: urlData } = supabase.storage.from("inspection-photos").getPublicUrl(path);
      storedUrl = urlData?.publicUrl ?? path;
    } catch {
      // Use original URL as fallback
    }
  }

  // Mark the item as completed
  checklist[nextIncompleteIdx] = {
    ...checklist[nextIncompleteIdx],
    completed: true,
    completed_at: new Date().toISOString(),
    photo_url: storedUrl,
  };

  // Calculate new completion %
  const total = checklist.length;
  const completed = checklist.filter((i) => i.completed).length;
  const pct = Math.round((completed / total) * 100);

  // Update task
  const newStatus = pct >= 100 ? "completed" : "in_progress";
  await supabase
    .from("pre_checkin_tasks")
    .update({ checklist, completion_pct: pct, status: newStatus })
    .eq("id", task.id);

  // Confirm to caretaker
  const itemName = (checklist[nextIncompleteIdx].task as string) ?? `Item ${nextIncompleteIdx + 1}`;

  if (pct >= 100) {
    await sendText(
      phone,
      `✅ "${itemName}" — Done!\n\nAll ${total} items completed! Villa is ready for the guest. Great work!`,
      "precheckin",
      task.villa_id,
    );
  } else {
    const remaining = total - completed;
    const nextItem = checklist.find((i) => !i.completed);
    const nextName = (nextItem?.task as string) ?? "Next item";

    await sendText(
      phone,
      `✅ "${itemName}" — Done! (${completed}/${total})\n\n${remaining} items left.\nNext: ${nextName}\n\nSend a photo when ready!`,
      "precheckin",
      task.villa_id,
    );
  }

  log.info("WEBHOOK", "Pre-checkin item completed", {
    taskId: task.id,
    itemIndex: nextIncompleteIdx,
    pct,
    staffId,
  });

  return { action: "precheckin_photo_processed" };
}

/**
 * Handle post-checkin guest feedback button responses.
 * Button IDs: feedback_excellent_{booking_id}, feedback_good_{booking_id}, feedback_issues_{booking_id}
 */
export async function handleGuestFeedback(
  phone: string,
  buttonId: string,
): Promise<{ action: string }> {
  const supabase = createClient();

  const parts = buttonId.split("_");
  const sentiment = parts[1]; // excellent, good, issues
  const bookingId = parts.slice(2).join("_");

  // Get booking info
  const { data: booking } = await supabase
    .from("bookings")
    .select("villa_id, guest_name, org_id")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking) {
    await sendText(phone, "Thank you for your feedback!", "precheckin");
    return { action: "feedback_booking_not_found" };
  }

  if (sentiment === "issues") {
    // Ask what's wrong
    await sendText(
      phone,
      "We're sorry to hear that. Please describe the issue and we'll address it immediately.\n\nYou can type a message or send a voice note.",
      "precheckin",
      booking.villa_id,
    );

    // Create a P1 ticket placeholder — will be updated when guest replies with details
    await supabase.from("maintenance_tickets").insert({
      org_id: booking.org_id,
      villa_id: booking.villa_id,
      title: `Guest issue reported at check-in`,
      description: `Guest ${booking.guest_name} reported issues at check-in. Awaiting details.`,
      category: "other",
      priority: "P1",
      status: "open",
      source: "guest_feedback",
    });

    // Store in review_analysis
    await supabase.from("review_analysis").insert({
      org_id: booking.org_id,
      villa_id: booking.villa_id,
      source: "post_checkout",
      original_text: "Guest reported issues at check-in",
      sentiment: "negative",
      categories: [],
      action_items: ["Follow up with guest for details"],
    });

    return { action: "feedback_issues_ticket_created" };
  }

  // Positive feedback
  const sentimentText = sentiment === "excellent" ? "positive" : "neutral";

  await supabase.from("review_analysis").insert({
    org_id: booking.org_id,
    villa_id: booking.villa_id,
    source: "post_checkout",
    original_text: `Guest rated check-in experience as ${sentiment}`,
    rating: sentiment === "excellent" ? 5 : 4,
    sentiment: sentimentText,
    categories: [],
  });

  await sendText(
    phone,
    sentiment === "excellent"
      ? "Thank you! We're thrilled you're enjoying your stay. If you need anything, just message us here!"
      : "Thank you for your feedback! If there's anything we can do to make your stay even better, just let us know.",
    "precheckin",
    booking.villa_id,
  );

  return { action: `feedback_${sentiment}_logged` };
}

/**
 * Send post-checkin feedback request to guest.
 * Called 2 hours after check-in time.
 */
export async function sendPostCheckinFeedback(
  supabase: SupabaseClient,
  bookingId: string,
  guestPhone: string,
  guestName: string,
  villaName: string,
): Promise<boolean> {
  const result = await sendInteractiveButtons(
    guestPhone,
    `Welcome to ${villaName}!`,
    `Hi ${guestName}! We hope everything is perfect.\nHow is your experience so far?`,
    [
      { id: `feedback_excellent_${bookingId}`, title: "Excellent" },
      { id: `feedback_good_${bookingId}`, title: "Good" },
      { id: `feedback_issues_${bookingId}`, title: "Issues" },
    ],
    "precheckin",
  );

  return result.success;
}

function extractImageUrl(content: Record<string, unknown>): string | null {
  if (typeof content.url === "string") return content.url;
  const image = content.image as Record<string, unknown> | undefined;
  if (image?.url && typeof image.url === "string") return image.url;
  const media = content.media as Record<string, unknown> | undefined;
  if (media?.url && typeof media.url === "string") return media.url;
  if (typeof content.mediaUrl === "string") return content.mediaUrl;
  return null;
}
