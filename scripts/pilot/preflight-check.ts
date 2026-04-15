/**
 * EKOS Pilot Pre-Flight Check
 *
 * Validates that a city is ready for pilot/rollout:
 * - Villas have data, GPS, templates
 * - Staff assigned with correct phones
 * - Agents deployed and cron jobs active
 * - WhatsApp webhook registered
 *
 * Usage: deno run --allow-net --allow-env scripts/pilot/preflight-check.ts [city_name]
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const cityName = Deno.args[0] ?? "Goa";

interface CheckResult {
  check: string;
  status: "PASS" | "WARN" | "FAIL";
  details: string;
}

const checks: CheckResult[] = [];

async function query(table: string, params: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  return await res.json();
}

function check(name: string, status: CheckResult["status"], details: string) {
  checks.push({ check: name, status, details });
}

console.log(`\nEKOS Pre-Flight Check: ${cityName}`);
console.log("=".repeat(50));

// 1. City exists
const cities = await query("cities", `name=ilike.${encodeURIComponent(cityName)}&select=id,name,city_head_id`) as Array<Record<string, unknown>>;
if (cities.length === 0) {
  check("City exists", "FAIL", `City "${cityName}" not found`);
  printResults();
  Deno.exit(1);
}
const cityId = cities[0].id as string;
check("City exists", "PASS", `ID: ${cityId}`);

// 2. City head assigned
if (cities[0].city_head_id) {
  const heads = await query("staff", `id=eq.${cities[0].city_head_id}&select=name,phone`) as Array<Record<string, unknown>>;
  check("City head assigned", heads[0]?.phone ? "PASS" : "WARN", `${heads[0]?.name ?? "Unknown"} — ${heads[0]?.phone ?? "NO PHONE"}`);
} else {
  check("City head assigned", "WARN", "No city_head_id set");
}

// 3. Villas with data
const villas = await query("villas", `city_id=eq.${cityId}&status=eq.active&select=id,name,latitude,longitude,sop_template_id,inventory_template_id`) as Array<Record<string, unknown>>;
check("Active villas", villas.length >= 5 ? "PASS" : "WARN", `${villas.length} active villas`);

// 4. Villas with GPS
const withGps = villas.filter((v) => v.latitude && v.longitude);
check("Villas with GPS", withGps.length === villas.length ? "PASS" : "WARN", `${withGps.length}/${villas.length} have GPS`);

// 5. Villas with SOP template
const withSop = villas.filter((v) => v.sop_template_id);
check("Villas with SOP template", withSop.length === villas.length ? "PASS" : "WARN", `${withSop.length}/${villas.length}`);

// 6. Villa assignments
const villaIds = villas.map((v) => `"${v.id}"`).join(",");
const assignments = await query("villa_assignments", `villa_id=in.(${villaIds})&assigned_until=is.null&select=villa_id,role,staff(name,phone,status)`) as Array<Record<string, unknown>>;
const villasWithCaretaker = new Set(assignments.filter((a) => a.role === "primary_caretaker").map((a) => a.villa_id));
check("Caretaker assignments", villasWithCaretaker.size === villas.length ? "PASS" : "FAIL", `${villasWithCaretaker.size}/${villas.length} villas have primary caretaker`);

// 7. Staff phones
const staffWithoutPhone = assignments.filter((a) => {
  const staff = a.staff as Record<string, unknown> | null;
  return !staff?.phone;
});
check("Staff phone numbers", staffWithoutPhone.length === 0 ? "PASS" : "FAIL", staffWithoutPhone.length === 0 ? "All staff have phones" : `${staffWithoutPhone.length} staff missing phone`);

// 8. Agent health (recent runs)
const agents = ["SENTINEL", "BRIEF", "GUARDIAN", "ATLAS", "PULSE", "NEXUS"];
for (const agent of agents) {
  const runs = await query("agent_runs", `agent_name=eq.${agent}&status=eq.success&order=completed_at.desc&limit=1`) as Array<Record<string, unknown>>;
  if (runs.length > 0) {
    const lastRun = new Date(runs[0].completed_at as string);
    const hoursAgo = Math.round((Date.now() - lastRun.getTime()) / 3_600_000);
    check(`Agent ${agent}`, hoursAgo < 48 ? "PASS" : "WARN", `Last run: ${hoursAgo}h ago`);
  } else {
    check(`Agent ${agent}`, "WARN", "No successful runs found");
  }
}

// 9. Penalty rules exist
const rules = await query("penalty_rules", "active=eq.true&select=id") as unknown[];
check("Penalty rules", rules.length >= 3 ? "PASS" : "WARN", `${rules.length} active rules`);

// 10. Webhook test
try {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({ message: { from: "+910000000000", type: "text", id: `preflight_${Date.now()}`, content: { text: "preflight" } } }),
  });
  check("Webhook reachable", res.ok ? "PASS" : "FAIL", `Status: ${res.status}`);
} catch (err) {
  check("Webhook reachable", "FAIL", (err as Error).message);
}

printResults();

function printResults() {
  console.log("\n" + "-".repeat(50));
  const passCount = checks.filter((c) => c.status === "PASS").length;
  const warnCount = checks.filter((c) => c.status === "WARN").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;

  for (const c of checks) {
    const icon = c.status === "PASS" ? "✅" : c.status === "WARN" ? "⚠️" : "❌";
    console.log(`${icon} ${c.check}: ${c.details}`);
  }

  console.log("\n" + "-".repeat(50));
  console.log(`Results: ${passCount} PASS | ${warnCount} WARN | ${failCount} FAIL`);

  if (failCount > 0) {
    console.log("\n🚫 NOT READY — fix FAIL items before pilot");
  } else if (warnCount > 0) {
    console.log("\n⚠️  READY WITH WARNINGS — review WARN items");
  } else {
    console.log("\n✅ READY FOR PILOT");
  }
}
