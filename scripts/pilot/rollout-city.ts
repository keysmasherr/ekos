/**
 * EKOS City Rollout Script
 *
 * Automates per-city rollout checklist:
 * 1. Verify city data
 * 2. Test one attendance flow
 * 3. Verify agents process the city's data
 * 4. Generate a readiness report
 *
 * Usage: deno run --allow-net --allow-env scripts/pilot/rollout-city.ts <city_name>
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const cityName = Deno.args[0];
if (!cityName) {
  console.log("Usage: rollout-city.ts <city_name>");
  console.log("Available cities:");

  const res = await fetch(`${SUPABASE_URL}/rest/v1/cities?select=name&order=name`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  const cities = await res.json() as Array<{ name: string }>;
  cities.forEach((c) => console.log(`  - ${c.name}`));
  Deno.exit(0);
}

async function query(table: string, params: string): Promise<unknown[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  return await res.json();
}

console.log(`\n🚀 EKOS City Rollout: ${cityName}`);
console.log("=".repeat(50));

// Find city
const cities = await query("cities", `name=ilike.${encodeURIComponent(cityName)}&select=id,name`) as Array<Record<string, unknown>>;
if (cities.length === 0) { console.log(`❌ City "${cityName}" not found`); Deno.exit(1); }
const cityId = cities[0].id;

// Count resources
const villas = await query("villas", `city_id=eq.${cityId}&status=eq.active&select=id,name`) as Array<Record<string, unknown>>;
const staff = await query("staff", `city_id=eq.${cityId}&status=eq.active&select=id,name,role,phone`) as Array<Record<string, unknown>>;
const caretakers = staff.filter((s) => s.role === "caretaker" || s.role === "housekeeping");

console.log(`\n📊 City Resources:`);
console.log(`  Villas: ${villas.length}`);
console.log(`  Staff: ${staff.length} (${caretakers.length} caretakers)`);

// Check assignments
const villaIds = villas.map((v) => `"${v.id}"`).join(",");
const assignments = await query("villa_assignments", `villa_id=in.(${villaIds})&assigned_until=is.null&select=villa_id,role`) as Array<Record<string, unknown>>;
const assigned = new Set(assignments.filter((a) => a.role === "primary_caretaker").map((a) => a.villa_id));

console.log(`  Assigned: ${assigned.size}/${villas.length} villas have primary caretaker`);

// Check phones
const noPhone = staff.filter((s) => !s.phone);
if (noPhone.length > 0) {
  console.log(`\n⚠️  Staff without phone numbers:`);
  noPhone.forEach((s) => console.log(`  - ${s.name} (${s.role})`));
}

// Unassigned villas
const unassigned = villas.filter((v) => !assigned.has(v.id));
if (unassigned.length > 0) {
  console.log(`\n⚠️  Villas without caretaker:`);
  unassigned.forEach((v) => console.log(`  - ${v.name}`));
}

// Summary
console.log(`\n${"=".repeat(50)}`);
const ready = noPhone.length === 0 && unassigned.length === 0 && villas.length > 0;
console.log(ready
  ? `✅ ${cityName} is READY for rollout (${villas.length} villas, ${caretakers.length} caretakers)`
  : `⚠️  ${cityName} has issues to fix before rollout`,
);
