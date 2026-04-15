import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { log } from "../_shared/logger.ts";
import * as dt from "../_shared/doubletick.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { type, to, template, text, interactive, media, context, villa_id } =
      body;

    if (!to || !type) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: to, type" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    let result;

    switch (type) {
      case "template":
        result = await dt.sendTemplate(
          to,
          template.name,
          template.placeholders ?? [],
          template.language ?? "en",
          context ?? "system",
          villa_id,
        );
        break;

      case "text":
        result = await dt.sendText(to, text, context ?? "system", villa_id);
        break;

      case "interactive":
        result = await dt.sendInteractiveButtons(
          to,
          interactive.header,
          interactive.body,
          interactive.buttons,
          context ?? "system",
          villa_id,
        );
        break;

      case "image":
        result = await dt.sendImage(
          to,
          media.url,
          media.caption,
          context ?? "system",
          villa_id,
        );
        break;

      case "document":
        result = await dt.sendDocument(
          to,
          media.url,
          media.filename,
          media.caption,
          context ?? "system",
          villa_id,
        );
        break;

      case "audio":
        result = await dt.sendAudio(
          to,
          media.url,
          context ?? "system",
          villa_id,
        );
        break;

      default:
        return new Response(
          JSON.stringify({ error: `Unknown message type: ${type}` }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          },
        );
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    log.error("SEND-WHATSAPP", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
