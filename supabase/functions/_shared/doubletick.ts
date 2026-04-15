import { createClient } from "./supabase-client.ts";
import { log } from "./logger.ts";

const BASE_URL = "https://public.doubletick.io";

function getHeaders() {
  const apiKey = Deno.env.get("DOUBLETICK_API_KEY");
  if (!apiKey) throw new Error("Missing DOUBLETICK_API_KEY");
  return {
    Authorization: `key ${apiKey}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function getFromNumber(): string {
  const num = Deno.env.get("DOUBLETICK_WABA_NUMBER");
  if (!num) throw new Error("Missing DOUBLETICK_WABA_NUMBER");
  return num;
}

interface SendResult {
  message_id: string | null;
  success: boolean;
}

async function doubletickPost(
  endpoint: string,
  body: unknown,
): Promise<SendResult> {
  try {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return {
      message_id: data?.messages?.[0]?.messageId ?? null,
      success: res.ok,
    };
  } catch (err) {
    log.error("DOUBLETICK", err);
    return { message_id: null, success: false };
  }
}

async function logMessage(
  to: string,
  messageType: string,
  content: Record<string, unknown>,
  context: string,
  messageId: string | null,
  villaId?: string,
) {
  try {
    const supabase = createClient();
    await supabase.from("conversation_logs").insert({
      phone: to,
      direction: "outbound",
      message_type: messageType,
      content,
      doubletick_message_id: messageId,
      delivery_status: messageId ? "sent" : "failed",
      context,
      villa_id: villaId ?? null,
    });
  } catch (err) {
    log.error("DOUBLETICK", err, { action: "log_message" });
  }
}

// --- Public API ---

export async function sendTemplate(
  to: string,
  templateName: string,
  placeholders: string[],
  language = "en",
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: {
          language,
          templateName,
          templateData: {
            body: { placeholders },
          },
        },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/template", body);
  await logMessage(to, "template", { templateName, placeholders }, context, result.message_id, villaId);
  return result;
}

export async function sendText(
  to: string,
  text: string,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: { text },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/text", body);
  await logMessage(to, "text", { text }, context, result.message_id, villaId);
  return result;
}

export async function sendInteractiveButtons(
  to: string,
  header: string,
  bodyText: string,
  buttons: Array<{ id: string; title: string }>,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: {
          type: "button",
          header: { type: "text", text: header },
          body: { text: bodyText },
          action: {
            buttons: buttons.map((b) => ({
              type: "reply",
              reply: { id: b.id, title: b.title },
            })),
          },
        },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/interactive", body);
  await logMessage(to, "interactive", { header, bodyText, buttons }, context, result.message_id, villaId);
  return result;
}

export async function sendInteractiveList(
  to: string,
  header: string,
  bodyText: string,
  buttonText: string,
  sections: Array<{
    title: string;
    rows: Array<{ id: string; title: string; description?: string }>;
  }>,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: {
          type: "list",
          header: { type: "text", text: header },
          body: { text: bodyText },
          action: { button: buttonText, sections },
        },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost(
    "/whatsapp/message/interactive-list",
    body,
  );
  await logMessage(to, "interactive", { header, bodyText, sections }, context, result.message_id, villaId);
  return result;
}

export async function sendImage(
  to: string,
  mediaUrl: string,
  caption?: string,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: { url: mediaUrl, caption: caption ?? "" },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/image", body);
  await logMessage(to, "image", { mediaUrl, caption }, context, result.message_id, villaId);
  return result;
}

export async function sendDocument(
  to: string,
  mediaUrl: string,
  filename: string,
  caption?: string,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: { url: mediaUrl, filename, caption: caption ?? "" },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/document", body);
  await logMessage(to, "document", { mediaUrl, filename, caption }, context, result.message_id, villaId);
  return result;
}

export async function sendAudio(
  to: string,
  mediaUrl: string,
  context = "system",
  villaId?: string,
): Promise<SendResult> {
  const body = {
    messages: [
      {
        content: { url: mediaUrl },
        from: getFromNumber(),
        to,
      },
    ],
  };
  const result = await doubletickPost("/whatsapp/message/audio", body);
  await logMessage(to, "audio", { mediaUrl }, context, result.message_id, villaId);
  return result;
}
