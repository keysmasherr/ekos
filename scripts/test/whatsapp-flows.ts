/**
 * EKOS Integration Tests — WhatsApp Flows
 *
 * Simulates inbound WhatsApp messages to the webhook and verifies
 * correct routing, processing, and responses.
 *
 * Usage: deno run --allow-net --allow-env scripts/test/whatsapp-flows.ts
 * Requires: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY in environment
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_URL = `${SUPABASE_URL}/functions/v1/whatsapp-webhook`;

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
  duration: number;
}

const results: TestResult[] = [];

async function callWebhook(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

async function querySupabase(table: string, params: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
  });
  return await res.json();
}

async function runTest(name: string, fn: () => Promise<{ passed: boolean; details: string }>) {
  const start = Date.now();
  try {
    const result = await fn();
    results.push({ name, ...result, duration: Date.now() - start });
  } catch (err) {
    results.push({ name, passed: false, details: `Error: ${(err as Error).message}`, duration: Date.now() - start });
  }
}

// ── W1: Attendance happy path ──────────────────────────────────────
await runTest("W1: Attendance (happy path)", async () => {
  const res = await callWebhook({
    message: {
      from: "+919999900001",
      type: "image",
      id: `test_w1_${Date.now()}`,
      content: { url: "https://example.com/selfie.jpg", latitude: 19.0760, longitude: 72.8777 },
    },
  });
  return {
    passed: res.ok === true,
    details: `Routed: ${JSON.stringify(res.routed ?? res.action)}`,
  };
});

// ── W5: Hindi voice note ───────────────────────────────────────────
await runTest("W5: Voice note (Hindi)", async () => {
  const res = await callWebhook({
    message: {
      from: "+919999900001",
      type: "audio",
      id: `test_w5_${Date.now()}`,
      content: { url: "https://example.com/audio.ogg" },
    },
  });
  return {
    passed: res.ok === true,
    details: `Action: ${res.action ?? "routed"}`,
  };
});

// ── W8: Manager approval ───────────────────────────────────────────
await runTest("W8: Manager approval", async () => {
  const res = await callWebhook({
    message: {
      from: "+919999900010",
      type: "interactive",
      id: `test_w8_${Date.now()}`,
      content: {
        interactive: { button_reply: { id: "approve_ticket_test123" } },
      },
    },
  });
  return {
    passed: res.ok === true,
    details: `Action: ${res.action ?? "processed"}`,
  };
});

// ── W13: Unknown number ────────────────────────────────────────────
await runTest("W13: Unknown number", async () => {
  const res = await callWebhook({
    message: {
      from: "+910000000000",
      type: "text",
      id: `test_w13_${Date.now()}`,
      content: { text: "Hello" },
    },
  });
  return {
    passed: res.ok === true && res.action === "unknown_registration_prompt",
    details: `Action: ${res.action}`,
  };
});

// ── W14: Deduplication ─────────────────────────────────────────────
await runTest("W14: Deduplication", async () => {
  const msgId = `test_dedup_${Date.now()}`;
  await callWebhook({ message: { from: "+919999900001", type: "text", id: msgId, content: { text: "test" } } });
  const res2 = await callWebhook({ message: { from: "+919999900001", type: "text", id: msgId, content: { text: "test" } } });
  return {
    passed: res2.dedup === true,
    details: `Dedup: ${res2.dedup}`,
  };
});

// ── Print results ──────────────────────────────────────────────────
console.log("\n" + "=".repeat(60));
console.log("EKOS WhatsApp Flow Tests");
console.log("=".repeat(60));

let passed = 0;
let failed = 0;
for (const r of results) {
  const icon = r.passed ? "✅" : "❌";
  console.log(`${icon} ${r.name} (${r.duration}ms)`);
  if (!r.passed) {
    console.log(`   ${r.details}`);
    failed++;
  } else {
    passed++;
  }
}

console.log("\n" + "-".repeat(60));
console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
console.log("=".repeat(60));

if (failed > 0) Deno.exit(1);
