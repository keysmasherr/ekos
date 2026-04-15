/**
 * EKOS Post-Launch Health Monitor
 *
 * Checks system health: agent runs, error rates, message delivery, performance.
 * Run periodically during the first 48 hours after launch.
 *
 * Usage: deno run --allow-net --allow-env scripts/pilot/monitor-health.ts
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function query(table: string, params: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, Prefer: "count=exact" },
  });
  const contentRange = res.headers.get("content-range") ?? "";
  const total = contentRange.split("/")[1];
  const data = await res.json();
  return data;
}

console.log("\nEKOS System Health Monitor");
console.log(`Time: ${new Date().toISOString()}`);
console.log("=".repeat(50));

// Agent run summary (last 24 hours)
const oneDayAgo = new Date(Date.now() - 24 * 3_600_000).toISOString();

console.log("\n📊 Agent Runs (last 24h):");
const agents = ["SENTINEL", "MAESTRO", "SCRIBE", "GUARDIAN", "ATLAS", "NEXUS", "PULSE", "BRIEF", "COACH", "ORACLE"];

for (const agent of agents) {
  const success = await query("agent_runs", `agent_name=eq.${agent}&status=eq.success&started_at=gte.${oneDayAgo}&select=id`) as unknown[];
  const errors = await query("agent_runs", `agent_name=eq.${agent}&status=eq.error&started_at=gte.${oneDayAgo}&select=id`) as unknown[];
  const total = success.length + errors.length;
  const errorRate = total > 0 ? Math.round((errors.length / total) * 100) : 0;
  const icon = errors.length === 0 ? "✅" : errorRate < 5 ? "⚠️" : "❌";
  console.log(`  ${icon} ${agent.padEnd(10)} ${success.length} ok / ${errors.length} err (${errorRate}%)`);
}

// Message delivery
console.log("\n📬 WhatsApp Messages (last 24h):");
const sent = await query("conversation_logs", `direction=eq.outbound&created_at=gte.${oneDayAgo}&select=delivery_status`) as Array<Record<string, unknown>>;
const delivered = sent.filter((m) => m.delivery_status === "delivered" || m.delivery_status === "read");
const failed = sent.filter((m) => m.delivery_status === "failed");
console.log(`  Total: ${sent.length} | Delivered: ${delivered.length} | Failed: ${failed.length}`);
if (sent.length > 0) {
  console.log(`  Delivery rate: ${Math.round((delivered.length / sent.length) * 100)}%`);
}

// Attendance today
console.log("\n📋 Today's Attendance:");
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const attendance = await query("attendance", `date=eq.${today}&select=status`) as Array<Record<string, unknown>>;
const present = attendance.filter((a) => a.status === "present").length;
const late = attendance.filter((a) => a.status === "late").length;
const absent = attendance.filter((a) => a.status === "absent").length;
console.log(`  Present: ${present} | Late: ${late} | Absent: ${absent}`);

// Open tickets
console.log("\n🔧 Tickets:");
const openTickets = await query("maintenance_tickets", "status=in.(open,assigned,in_progress)&select=id,sla_breached") as Array<Record<string, unknown>>;
const breached = openTickets.filter((t) => t.sla_breached);
console.log(`  Open: ${openTickets.length} | SLA Breached: ${breached.length}`);

// PULSE freshness
console.log("\n⏱️  Data Freshness:");
const pulseRuns = await query("agent_runs", "agent_name=eq.PULSE&status=eq.success&order=completed_at.desc&limit=1&select=completed_at,metadata") as Array<Record<string, unknown>>;
if (pulseRuns.length > 0) {
  const lastPulse = new Date(pulseRuns[0].completed_at as string);
  const minAgo = Math.round((Date.now() - lastPulse.getTime()) / 60_000);
  const icon = minAgo < 10 ? "✅" : minAgo < 30 ? "⚠️" : "❌";
  console.log(`  ${icon} Last PULSE refresh: ${minAgo} minutes ago`);
} else {
  console.log("  ❌ No PULSE runs found");
}

console.log("\n" + "=".repeat(50));
