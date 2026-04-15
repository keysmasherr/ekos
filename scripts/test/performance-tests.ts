/**
 * EKOS Performance Tests
 *
 * Measures response times for critical paths.
 *
 * Usage: deno run --allow-net --allow-env scripts/test/performance-tests.ts
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface PerfResult {
  name: string;
  target: string;
  actual: number;
  passed: boolean;
}

const results: PerfResult[] = [];

async function measure(name: string, targetMs: number, fn: () => Promise<void>) {
  const start = Date.now();
  try {
    await fn();
  } catch {
    // Measure even on failure
  }
  const elapsed = Date.now() - start;
  results.push({ name, target: `<${targetMs}ms`, actual: elapsed, passed: elapsed < targetMs });
}

// ── Dashboard API (mv_pulse_dashboard) ─────────────────────────────
await measure("Dashboard KPI load", 2000, async () => {
  await fetch(`${SUPABASE_URL}/rest/v1/mv_pulse_dashboard?select=*`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
});

// ── Webhook response time ──────────────────────────────────────────
await measure("Webhook response", 5000, async () => {
  await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({
      message: { from: "+910000000000", type: "text", id: `perf_${Date.now()}`, content: { text: "test" } },
    }),
  });
});

// ── PULSE refresh ──────────────────────────────────────────────────
await measure("PULSE materialized view refresh", 30000, async () => {
  await fetch(`${SUPABASE_URL}/functions/v1/agent-pulse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: "{}",
  });
});

// ── SENTINEL scan ──────────────────────────────────────────────────
await measure("SENTINEL full scan", 5000, async () => {
  await fetch(`${SUPABASE_URL}/functions/v1/agent-sentinel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: "{}",
  });
});

// ── SCRIBE keyword analysis ────────────────────────────────────────
await measure("SCRIBE keyword analysis", 1000, async () => {
  await fetch(`${SUPABASE_URL}/functions/v1/agent-scribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({ text: "pipe leak bathroom pani bahut aa raha", source: "whatsapp_text", phone: "+910000000000", message_id: "" }),
  });
});

// ── Ticket list query ──────────────────────────────────────────────
await measure("Ticket list (200 rows)", 2000, async () => {
  await fetch(`${SUPABASE_URL}/rest/v1/maintenance_tickets?select=id,title,category,priority,status,sla_deadline,created_at&limit=200&order=created_at.desc`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
});

// ── Villa health history ───────────────────────────────────────────
await measure("Villa health history (90 days)", 1000, async () => {
  await fetch(`${SUPABASE_URL}/rest/v1/villa_health_history?select=date,health_score&limit=90&order=date.desc`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
});

// ── Print results ──────────────────────────────────────────────────
console.log("\n" + "=".repeat(60));
console.log("EKOS Performance Tests");
console.log("=".repeat(60));

let passed = 0;
let failed = 0;
for (const r of results) {
  const icon = r.passed ? "✅" : "❌";
  console.log(`${icon} ${r.name}: ${r.actual}ms (target: ${r.target})`);
  if (r.passed) passed++;
  else failed++;
}

console.log("\n" + "-".repeat(60));
console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);
console.log("=".repeat(60));

if (failed > 0) Deno.exit(1);
