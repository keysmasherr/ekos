import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "../_shared/supabase-client.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";

// Minimum audio size (~1 second of OGG/opus at low bitrate)
const MIN_AUDIO_BYTES = 5_000;
// Maximum audio duration we process in one shot (~5 minutes of OGG at typical bitrate)
const MAX_AUDIO_BYTES = 25_000_000;

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();

  try {
    const { audio_url, language_hint, staff_id, message_id } = await req.json();

    if (!audio_url) {
      return new Response(
        JSON.stringify({ error: "Missing audio_url" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Download audio
    const audioRes = await fetch(audio_url);
    if (!audioRes.ok) {
      throw new Error(`Failed to download audio: ${audioRes.status}`);
    }
    const audioBlob = await audioRes.blob();

    // Validate audio size
    if (audioBlob.size < MIN_AUDIO_BYTES) {
      return new Response(
        JSON.stringify({
          error: "audio_too_short",
          message: "Voice note too short, please try again with a longer message.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (audioBlob.size > MAX_AUDIO_BYTES) {
      log.warn("TRANSCRIBE", "Audio exceeds max size, will attempt anyway", {
        size: audioBlob.size,
        staff_id,
      });
    }

    // Store in Supabase Storage
    const supabase = createClient();
    const filename = `${staff_id ?? "unknown"}/${Date.now()}.ogg`;
    const { error: uploadError } = await supabase.storage
      .from("voice-notes")
      .upload(filename, audioBlob, {
        contentType: audioBlob.type || "audio/ogg",
        upsert: false,
      });

    if (uploadError) {
      log.warn("TRANSCRIBE", "Storage upload failed (non-fatal)", {
        error: uploadError.message,
        filename,
      });
    }

    // Call Whisper API with retry
    const openaiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiKey) throw new Error("Missing OPENAI_API_KEY");

    const language = language_hint ?? "hi";
    let transcription: string | null = null;
    let lastError: string | null = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const formData = new FormData();
        formData.append("file", audioBlob, "audio.ogg");
        formData.append("model", "whisper-1");
        formData.append("language", language);

        const whisperRes = await fetch(
          "https://api.openai.com/v1/audio/transcriptions",
          {
            method: "POST",
            headers: { Authorization: `Bearer ${openaiKey}` },
            body: formData,
          },
        );

        if (!whisperRes.ok) {
          lastError = await whisperRes.text();
          log.warn("TRANSCRIBE", `Whisper attempt ${attempt + 1} failed: ${whisperRes.status}`, {
            error: lastError,
          });
          continue;
        }

        const result = await whisperRes.json();
        transcription = result.text;
        break;
      } catch (err) {
        lastError = (err as Error).message;
        log.warn("TRANSCRIBE", `Whisper attempt ${attempt + 1} threw`, { error: lastError });
      }
    }

    if (!transcription) {
      return new Response(
        JSON.stringify({
          error: "transcription_failed",
          message: `Whisper API failed after 2 attempts: ${lastError}`,
          storage_path: filename,
        }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Update conversation_logs if message_id provided
    if (message_id) {
      await supabase
        .from("conversation_logs")
        .update({
          content: { transcription, storage_path: filename },
          processed: true,
          processed_by: "transcribe",
        })
        .eq("id", message_id);
    }

    log.info("TRANSCRIBE", "Transcription complete", {
      staff_id,
      message_id,
      duration_ms: Date.now() - startTime,
      text_length: transcription.length,
      language,
    });

    return new Response(
      JSON.stringify({
        transcription,
        language,
        storage_path: filename,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("TRANSCRIBE", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
