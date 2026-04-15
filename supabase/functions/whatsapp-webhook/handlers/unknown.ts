import { sendText } from "../../_shared/doubletick.ts";
import { log } from "../../_shared/logger.ts";

/**
 * Handles messages from unregistered phone numbers.
 * Sends registration instructions and logs the attempt.
 */
export async function handleUnknown(
  phone: string,
  _content: Record<string, unknown>,
): Promise<{ action: string }> {
  log.info("WEBHOOK", "Message from unregistered number", { phone });

  await sendText(
    phone,
    "Welcome to EKOS! Your phone number is not registered in our system.\n\nIf you are an Ekostay staff member, please contact your manager to register your number.\n\nIf you are a homeowner, please reach out to the Ekostay office for setup.",
    "webhook",
  );

  return { action: "unknown_registration_prompt" };
}
