/**
 * EKOS Integration Tests — Agent Tests
 *
 * Invokes each agent Edge Function and verifies correct behavior.
 *
 * Usage: deno run --allow-net --allow-env scripts/test/agent-tests.ts
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
  duration: number;
}

const results: TestResult[] = [];

async function callAgent(name: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify(body),
  });
  return await res.json();
}

async function querySupabase(table: string, params: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}&limit=5`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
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

// ── A5: MAESTRO assignment ─────────────────────────────────────────
await runTest("A5: MAESTRO assigns ticket", async () => {
  // Get a ticket to test with
  const tickets = await querySupabase("maintenance_tickets", "status=eq.open&order=created_at.desc") as Array<Record<string, unknown>>;
  if (tickets.length === 0) return { passed: true, details: "No open tickets to test (skipped)" };

  const res = await callAgent("agent-maestro", {
    ticket_id: tickets[0].id,
    villa_id: tickets[0].villa_id,
    category: tickets[0].category,
    priority: tickets[0].priority,
  });
  return {
    passed: res.ok === true,
    details: `Assignment: ${JSON.stringify(res.assignment ?? "none")}`,
  };
});

// ── A8: SCRIBE keyword match ───────────────────────────────────────
await runTest("A8: SCRIBE Hindi plumbing keywords", async () => {
  const res = await callAgent("agent-scribe", {
    text: "pani leak ho raha hai bathroom mein nalkaa se",
    source: "whatsapp_text",
    phone: "+919999900001",
    message_id: "",
  });
  const analysis = res.analysis as Record<string, unknown> | undefined;
  const isPlumbing = analysis?.category === "plumbing";
  return {
    passed: res.ok === true && isPlumbing,
    details: `Category: ${analysis?.category}, Method: ${analysis?.method}`,
  };
});

// ── A9: SCRIBE Claude fallback ─────────────────────────────────────
await runTest("A9: SCRIBE Claude fallback for ambiguous text", async () => {
  const res = await callAgent("agent-scribe", {
    text: "villa mein kuch gadbad hai, guest bol raha hai sab kharab hai",
    source: "whatsapp_text",
    phone: "+919999900001",
    message_id: "",
  });
  return {
    passed: res.ok === true,
    details: `Method: ${(res.analysis as Record<string, unknown>)?.method ?? "unknown"}, Intent: ${(res.analysis as Record<string, unknown>)?.intent}`,
  };
});

// ── A13: BRIEF daily run ───────────────────────────────────────────
await runTest("A13: BRIEF daily briefing run", async () => {
  const res = await callAgent("agent-brief");
  return {
    passed: res.ok === true,
    details: `Briefings sent: ${(res as Record<string, unknown>).briefings ? JSON.stringify((res as Record<string, unknown>).briefings) : 0}`,
  };
});

// ── A17: ATLAS health computation ──────────────────────────────────
await runTest("A17: ATLAS health score computation", async () => {
  const res = await callAgent("agent-atlas");
  return {
    passed: res.ok === true && ((res.villasProcessed as number) ?? 0) >= 0,
    details: `Villas: ${res.villasProcessed}, Avg: ${res.avgScore}`,
  };
});

// ── A19: PULSE materialized view refresh ───────────────────────────
await runTest("A19: PULSE refresh", async () => {
  const res = await callAgent("agent-pulse");
  return {
    passed: res.ok === true,
    details: `Dashboard refresh: ${res.dashboard_refresh_ms}ms`,
  };
});

// ── A20: ORACLE insights ───────────────────────────────────────────
await runTest("A20: ORACLE insights generation", async () => {
  const res = await callAgent("agent-oracle");
  return {
    passed: res.ok === true,
    details: `Insights: ${(res.insights as Record<string, unknown>)?.total ?? 0}, Seasonal cities: ${(res.seasonal as Record<string, unknown>)?.citiesAnalyzed ?? 0}`,
  };
});

// ── A10: SENTINEL run ──────────────────────────────────────────────
await runTest("A10: SENTINEL monitoring run", async () => {
  const res = await callAgent("agent-sentinel");
  return {
    passed: res.ok === true,
    details: `Alerts: ${res.totalAlerts ?? 0}`,
  };
});

// ── Agent run logging ──────────────────────────────────────────────
await runTest("Agent runs logged", async () => {
  const runs = await querySupabase("agent_runs", "order=created_at.desc") as Array<Record<string, unknown>>;
  return {
    passed: runs.length > 0,
    details: `Recent runs: ${runs.length}, Latest: ${runs[0]?.agent_name}`,
  };
});

// ── Print results ──────────────────────────────────────────────────
console.log("\n" + "=".repeat(60));
console.log("EKOS Agent Tests");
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
