import { createClient } from "../../_shared/supabase-client.ts";
import { sendText } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

const SUPABASE_URL = () => Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = () => Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/**
 * Handles voice/audio messages from any staff member.
 * Flow: extract media URL → call transcribe function → ack sender → update logs.
 * SCRIBE agent (Step 08) will further process the transcription for intent/category.
 */
export async function handleVoiceNote(
  phone: string,
  content: Record<string, unknown>,
  staffId: string,
  orgId: string,
  languageHint: string = "hi",
): Promise<{ action: string }> {
  const supabase = createClient();

  // Extract media/audio URL from DoubleTick payload
  const audioUrl = extractAudioUrl(content);

  if (!audioUrl) {
    log.warn("WEBHOOK", "Voice handler: no audio URL found", { content });
    await sendText(phone, "Could not process voice note. Please try again.", "webhook");
    return { action: "voice_no_url" };
  }

  // Send acknowledgment immediately
  await sendText(phone, "🎙️ Voice note received, processing...", "webhook");

  try {
    // Call the transcribe Edge Function
    const transcribeUrl = `${SUPABASE_URL()}/functions/v1/transcribe`;
    const res = await fetch(transcribeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${SUPABASE_ANON_KEY()}`,
      },
      body: JSON.stringify({
        audio_url: audioUrl,
        language_hint: languageHint,
        staff_id: staffId,
        message_id: null,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Transcribe function returned ${res.status}: ${errText}`);
    }

    const { transcription, language, storage_path } = await res.json();

    if (!transcription || transcription.trim().length === 0) {
      await sendText(
        phone,
        "Voice note was too short or unclear. Please try again with a longer message.",
        "webhook",
      );
      return { action: "voice_empty_transcription" };
    }

    // Update the conversation log with the transcription
    // Find the most recent inbound audio message from this phone
    const { data: logEntry } = await supabase
      .from("conversation_logs")
      .select("id, content")
      .eq("phone", phone)
      .eq("direction", "inbound")
      .eq("message_type", "audio")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (logEntry) {
      const updatedContent = {
        ...(typeof logEntry.content === "object" ? logEntry.content : {}),
        transcription,
        transcription_language: language,
        storage_path,
      };

      await supabase
        .from("conversation_logs")
        .update({
          content: updatedContent,
          processed: false,
          processed_by: "voice_handler_pending_scribe",
        })
        .eq("id", logEntry.id);
    }

    // Send transcription back to user for confirmation
    const preview =
      transcription.length > 200
        ? transcription.substring(0, 200) + "..."
        : transcription;

    await sendText(
      phone,
      `Transcription:\n"${preview}"\n\nThis has been logged and will be processed.`,
      "webhook",
    );

    log.info("WEBHOOK", "Voice note transcribed", {
      staffId,
      language,
      textLength: transcription.length,
      storagePath: storage_path,
    });

    return { action: "voice_transcribed" };
  } catch (error) {
    log.error("WEBHOOK", error, { action: "voice_transcription" });

    // Retry once
    try {
      const retryRes = await fetch(`${SUPABASE_URL()}/functions/v1/transcribe`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SUPABASE_ANON_KEY()}`,
        },
        body: JSON.stringify({
          audio_url: audioUrl,
          language_hint: languageHint,
          staff_id: staffId,
        }),
      });

      if (retryRes.ok) {
        const { transcription } = await retryRes.json();
        if (transcription) {
          await sendText(phone, `Transcription:\n"${transcription}"`, "webhook");
          return { action: "voice_transcribed_retry" };
        }
      }
    } catch {
      // Retry also failed
    }

    // Both attempts failed — alert the sender and mark for manual review
    await sendText(
      phone,
      "Sorry, we couldn't transcribe your voice note. It has been saved and will be reviewed manually.",
      "webhook",
    );

    // Update log as failed
    const { data: logEntry } = await supabase
      .from("conversation_logs")
      .select("id")
      .eq("phone", phone)
      .eq("direction", "inbound")
      .eq("message_type", "audio")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (logEntry) {
      await supabase
        .from("conversation_logs")
        .update({ processed_by: "transcription_failed" })
        .eq("id", logEntry.id);
    }

    return { action: "voice_transcription_failed" };
  }
}

/**
 * Extract audio URL from various DoubleTick payload formats.
 */
function extractAudioUrl(content: Record<string, unknown>): string | null {
  // Direct URL field
  if (typeof content.url === "string") return content.url;

  // Nested audio object
  const audio = content.audio as Record<string, unknown> | undefined;
  if (audio?.url && typeof audio.url === "string") return audio.url;
  if (audio?.link && typeof audio.link === "string") return audio.link;

  // Media object
  const media = content.media as Record<string, unknown> | undefined;
  if (media?.url && typeof media.url === "string") return media.url;
  if (media?.link && typeof media.link === "string") return media.link;

  // DoubleTick specific: mediaUrl
  if (typeof content.mediaUrl === "string") return content.mediaUrl;

  return null;
}
