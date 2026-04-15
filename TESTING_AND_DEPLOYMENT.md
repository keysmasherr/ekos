# EKOS — Testing & Deployment Guide

This document covers how to set up, test, deploy, and launch EKOS from scratch. Written for AI agents (Replit, Claude, etc.) picking up this codebase.

---

## Project Structure

```
ekos/
├── supabase/
│   ├── config.toml                    # Supabase project config
│   ├── seed.sql                       # Seed data
│   ├── migrations/                    # 11 SQL migrations (run in order)
│   │   ├── 001_core_tables.sql        # orgs, cities, staff, villas, assignments
│   │   ├── 002_operations_tables.sql  # bookings, tickets, attendance, penalties, SOPs
│   │   ├── 003_config_tables.sql      # approval_matrix
│   │   ├── 004_support_tables.sql     # agent_runs, reviews, notifications, leave, restock
│   │   ├── 005_indexes.sql
│   │   ├── 006_rls_policies.sql
│   │   ├── 007_materialized_views.sql # mv_pulse_dashboard, mv_staff_performance + refresh fns
│   │   ├── 008_triggers.sql           # SLA deadline, MAESTRO trigger, SOP completion
│   │   ├── 009_cron_jobs.sql          # pg_cron schedules for all agents
│   │   ├── 010_storage_buckets.sql    # selfies, inspection-photos, voice-notes, documents
│   │   └── 011_vendor_stats_function.sql # auto-update vendor metrics on ticket resolve
│   └── functions/                     # 15 Supabase Edge Functions (Deno/TypeScript)
│       ├── _shared/                   # Shared: supabase-client, doubletick, logger, constants, cors, geo, i18n
│       ├── whatsapp-webhook/          # Inbound webhook + 9 handler modules
│       ├── send-whatsapp/             # Outbound message sender
│       ├── transcribe/                # Whisper voice transcription
│       ├── agent-sentinel/            # SLA breach + escalation (5 files)
│       ├── agent-maestro/             # Ticket auto-assignment (3 files)
│       ├── agent-scribe/              # NLP: keyword + Claude AI (5 files)
│       ├── agent-guardian/            # SOP compliance scan (3 files)
│       ├── agent-brief/               # Daily briefings (3 files)
│       ├── agent-nexus/               # Booking sync from Laravel (3 files)
│       ├── agent-atlas/               # Villa health scores (2 files)
│       ├── agent-pulse/               # Materialized view refresh (1 file)
│       ├── agent-oracle/              # Predictive analytics + Claude AI (5 files)
│       ├── agent-coach/               # Weekly staff performance + Claude AI (3 files)
│       ├── generate-owner-report/     # Monthly homeowner reports
│       └── review-sync/               # OTA review sync from Rannkly
├── dashboard/                         # Next.js 14 app (React + Tailwind + Recharts)
│   ├── package.json                   # deps: @supabase/ssr, lucide-react, recharts, date-fns
│   ├── src/
│   │   ├── app/                       # App Router pages
│   │   │   ├── login/                 # Phone OTP login
│   │   │   ├── dashboard/             # Main dashboard (protected)
│   │   │   │   ├── page.tsx           # Command Center (KPIs, charts, alerts)
│   │   │   │   ├── maintenance/       # Ticket list + detail slide-out
│   │   │   │   ├── staff/             # Staff list + detail + attendance
│   │   │   │   ├── villas/            # Villa list + detail + health breakdown
│   │   │   │   ├── operations-day/    # Ops Day scheduling + inspection forms
│   │   │   │   ├── inventory/         # Audit form + restock orders
│   │   │   │   ├── vendors/           # Vendor list + detail + CRUD
│   │   │   │   ├── admin/             # Penalty rules, SOP/inventory templates, approval matrix
│   │   │   │   └── settings/
│   │   │   ├── owner/                 # Homeowner portal (separate layout)
│   │   │   └── access-denied/
│   │   ├── components/                # Reusable components by domain
│   │   │   ├── ui/                    # StatCard, DataTable, Modal, Sidebar, Header, badges, etc.
│   │   │   ├── dashboard/             # KpiCards, AlertFeed, QuickActions, 4 chart components
│   │   │   ├── maintenance/           # TicketList, TicketDetail, CreateTicketModal
│   │   │   ├── staff/                 # StaffList, AttendanceCalendar, PenaltyLedger, PerformanceChart, Leaderboard
│   │   │   ├── villas/                # VillaList, HealthBreakdown, HealthHistory, AmenityTracker, BookingCalendar, PreCheckinStatus
│   │   │   ├── admin/                 # DynamicListBuilder (reusable)
│   │   │   ├── operations-day/        # ScheduleModal, FrontendForm, BackendForm
│   │   │   ├── inventory/             # InventoryOverview, AuditForm, RestockOrders, DamageLog
│   │   │   ├── owner/                 # VillaOverview, RevenueChart, BlockDates
│   │   │   └── quality/               # ReviewFeed, SentimentChart, TrendingIssues
│   │   ├── lib/
│   │   │   ├── supabase/client.ts     # Browser Supabase client
│   │   │   ├── supabase/server.ts     # Server component Supabase client
│   │   │   ├── auth/roles.ts          # RBAC menu items + role helpers
│   │   │   └── hooks/                 # useAuth, useRealtimeAlerts
│   │   └── middleware.ts              # Auth redirect middleware
├── scripts/
│   ├── migrate/                       # Python data migration pipeline
│   │   ├── main.py                    # Orchestrator (--step, --only, --validate)
│   │   ├── config.py                  # Supabase + Laravel API config
│   │   ├── utils.py                   # Date/phone normalization, fuzzy match, CSV helpers
│   │   ├── validate.py                # Post-migration validation
│   │   ├── requirements.txt           # requests, python-dotenv
│   │   ├── importers/                 # 12 ordered importers (01-12)
│   │   ├── data/                      # Place CSV/Excel source files here
│   │   └── output/                    # Generated identity maps + reports
│   ├── test/                          # Integration test scripts
│   │   ├── whatsapp-flows.ts          # Simulates WhatsApp messages → webhook
│   │   ├── agent-tests.ts             # Invokes each agent, verifies output
│   │   ├── rls-tests.sql              # RLS policy verification queries
│   │   └── performance-tests.ts       # Response time benchmarks
│   └── pilot/                         # Launch operations scripts
│       ├── preflight-check.ts         # Per-city readiness validator
│       ├── monitor-health.ts          # Post-launch system health dashboard
│       └── rollout-city.ts            # City-by-city rollout automation
├── .env.example                       # All required env vars
├── .gitignore
└── CLAUDE.md                          # AI assistant instructions
```

---

## Environment Variables

Create `ekos/.env` (never commit this):

```env
# Supabase
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...          # service_role key — full DB access

# DoubleTick WhatsApp API
DOUBLETICK_API_KEY=your_key
DOUBLETICK_WABA_NUMBER=+91XXXXXXXXXX
DOUBLETICK_WEBHOOK_SECRET=your_secret

# AI / Transcription
ANTHROPIC_API_KEY=sk-ant-...         # For SCRIBE, ORACLE, COACH
OPENAI_API_KEY=sk-...                # For Whisper voice transcription

# External APIs (optional for initial testing)
LARAVEL_API_BASE_URL=https://ekostay-api.example.com
LARAVEL_API_KEY=your_key
RANNKLY_API_KEY=your_key

# Dashboard (Next.js)
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

For the dashboard, also create `ekos/dashboard/.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

---

## Step-by-Step Setup

### 1. Database Setup

**Option A: Hosted Supabase (recommended)**
1. Create a project at https://supabase.com
2. Go to SQL Editor
3. Run each migration file in order: `001_core_tables.sql` through `011_vendor_stats_function.sql`
4. Enable the `pg_net` extension (needed for MAESTRO trigger)
5. Enable the `pg_cron` extension (needed for scheduled agents)
6. Copy the project URL, anon key, and service role key into `.env`

**Option B: Local Supabase**
```bash
cd ekos/supabase
supabase start        # Starts local Postgres + API + Auth
supabase db reset     # Runs all migrations
```

**Verify:**
```sql
SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';
-- Should return 35+
```

### 2. Seed Test Data

```bash
cd ekos/scripts/migrate
pip install -r requirements.txt

# Seed foundation data (no CSV files needed — uses defaults)
python main.py --only 1    # Create Ekostay organization
python main.py --only 2    # Seed 12 cities
python main.py --only 9    # Default SOP templates (daily/weekly/monthly)
python main.py --only 10   # Default inventory template (18 items)
python main.py --only 12   # Default penalty rules (7 rules)
```

Then insert test staff and villas. You can do this via SQL:

```sql
-- Get the org_id and a city_id first
SELECT id FROM organizations LIMIT 1;          -- → <org_id>
SELECT id, name FROM cities WHERE name = 'Goa'; -- → <city_id>

-- Test caretaker (WhatsApp-facing)
INSERT INTO staff (org_id, name, phone, role, city_id, status, preferred_language)
VALUES ('<org_id>', 'Raju Caretaker', '+919999900001', 'caretaker', '<city_id>', 'active', 'hi');

-- Test manager
INSERT INTO staff (org_id, name, phone, role, city_id, status, preferred_language)
VALUES ('<org_id>', 'Priya Manager', '+919999900010', 'regional_manager', '<city_id>', 'active', 'en');

-- Test founder
INSERT INTO staff (org_id, name, phone, role, status, preferred_language)
VALUES ('<org_id>', 'Eshaan Founder', '+919999900020', 'founder', 'active', 'en');

-- Test villa
INSERT INTO villas (org_id, name, city_id, latitude, longitude, bedroom_count, status, geo_fence_radius_m)
VALUES ('<org_id>', 'Villa Serenity Goa', '<city_id>', 15.4909, 73.8278, 4, 'active', 500);

-- Assign caretaker to villa
INSERT INTO villa_assignments (villa_id, staff_id, role)
VALUES ('<villa_id>', '<caretaker_staff_id>', 'primary_caretaker');
```

### 3. Deploy Edge Functions

```bash
cd ekos/supabase

# Set environment secrets for Edge Functions
supabase secrets set \
  DOUBLETICK_API_KEY=xxx \
  DOUBLETICK_WABA_NUMBER=+91xxx \
  DOUBLETICK_WEBHOOK_SECRET=xxx \
  ANTHROPIC_API_KEY=sk-ant-xxx \
  OPENAI_API_KEY=sk-xxx \
  SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Deploy all functions
supabase functions deploy whatsapp-webhook
supabase functions deploy send-whatsapp
supabase functions deploy transcribe
supabase functions deploy agent-scribe
supabase functions deploy agent-maestro
supabase functions deploy agent-sentinel
supabase functions deploy agent-guardian
supabase functions deploy agent-brief
supabase functions deploy agent-nexus
supabase functions deploy agent-atlas
supabase functions deploy agent-pulse
supabase functions deploy agent-oracle
supabase functions deploy agent-coach
supabase functions deploy generate-owner-report
supabase functions deploy review-sync
```

### 4. Test Functions Individually

```bash
PROJECT_URL="https://xxxxx.supabase.co"
SERVICE_KEY="eyJ..."

# Test PULSE (safest — no external deps)
curl -s -X POST "$PROJECT_URL/functions/v1/agent-pulse" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" -d '{}' | jq .

# Test SCRIBE keyword matching (no Claude API needed)
curl -s -X POST "$PROJECT_URL/functions/v1/agent-scribe" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"text":"pani leak ho raha hai bathroom mein","source":"whatsapp_text","phone":"+919999900001","message_id":""}' | jq .
# Expected: category=plumbing, method=keyword

# Test ATLAS
curl -s -X POST "$PROJECT_URL/functions/v1/agent-atlas" \
  -H "Authorization: Bearer $SERVICE_KEY" -d '{}' | jq .

# Test BRIEF
curl -s -X POST "$PROJECT_URL/functions/v1/agent-brief" \
  -H "Authorization: Bearer $SERVICE_KEY" -d '{}' | jq .

# Test webhook (simulates unknown number)
curl -s -X POST "$PROJECT_URL/functions/v1/whatsapp-webhook" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -d '{"message":{"from":"+910000000000","type":"text","id":"test1","content":{"text":"hello"}}}' | jq .
# Expected: action=unknown_registration_prompt
```

### 5. Start the Dashboard

```bash
cd ekos/dashboard
npm install
npm run dev
# → http://localhost:3000
```

**Test auth:**
1. Navigate to http://localhost:3000/login
2. Enter a test staff phone number → receive OTP via Supabase Auth
3. Verify OTP → should redirect to `/dashboard`
4. Sidebar should show role-appropriate menu items

**Note:** For Supabase phone auth to work, you need to enable a phone provider in Supabase Dashboard → Authentication → Providers. For local testing, you can use the "Phone (Test OTP)" provider which auto-confirms any OTP.

### 6. Register WhatsApp Webhook

```bash
curl -X POST https://public.doubletick.io/webhook/register \
  -H "Authorization: key $DOUBLETICK_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"$PROJECT_URL/functions/v1/whatsapp-webhook\",\"events\":[\"message\",\"message_status\"]}"
```

### 7. Live WhatsApp Testing

Send real messages from the test caretaker's phone to the DoubleTick WABA number:

| Test | Send | Expected Response |
|------|------|-------------------|
| Attendance | Selfie photo (6-9 AM IST) | "Attendance recorded" or "Share location" |
| Voice note | Hindi audio about "pipe leak" | Transcription + ticket confirmation |
| Help menu | Type "help" | Interactive list with options |
| Maintenance | Type "ac kharab hai" | Ticket created (category: ac) |
| Unknown number | Message from unregistered phone | Registration prompt |

Check the `conversation_logs` table to verify all messages are logged.

---

## Running the Test Suites

```bash
# Requires Deno installed: https://deno.land/
# Set env vars first: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

# WhatsApp flow tests
deno run --allow-net --allow-env ekos/scripts/test/whatsapp-flows.ts

# Agent integration tests
deno run --allow-net --allow-env ekos/scripts/test/agent-tests.ts

# Performance benchmarks
deno run --allow-net --allow-env ekos/scripts/test/performance-tests.ts

# RLS security tests — run in Supabase SQL Editor
# (copy contents of ekos/scripts/test/rls-tests.sql)

# Post-migration validation
cd ekos/scripts/migrate && python main.py --validate
```

---

## Activating Cron Jobs (Production)

The schedules are defined in `009_cron_jobs.sql`. After deploying functions, activate them in the Supabase dashboard under Database → Extensions → pg_cron, or run:

```sql
-- These should already be created by the migration, but verify:
SELECT * FROM cron.job ORDER BY jobname;
```

| Agent | Cron Expression | IST Time | Purpose |
|-------|----------------|----------|---------|
| PULSE | `*/5 * * * *` | Every 5 min | Refresh dashboard materialized views |
| SENTINEL | `*/15 * * * *` | Every 15 min | SLA breaches, escalation, attendance gaps |
| NEXUS | `*/30 * * * *` | Every 30 min | Sync bookings from Laravel API |
| BRIEF | `30 0 * * *` | 6:00 AM IST | Daily caretaker briefings + SOP creation |
| ORACLE | `30 0 * * *` | 6:00 AM IST | Predictive analytics + insights |
| ATLAS | `30 20 * * *` | 2:00 AM IST | Villa health score computation |
| GUARDIAN | `30 17 * * *` | 11:00 PM IST | SOP compliance scan + fines |
| COACH | `30 3 * * 1` | Mon 9:00 AM IST | Weekly performance messages |
| REVIEW-SYNC | `0 */6 * * *` | Every 6 hours | OTA review sync from Rannkly |

---

## Pilot Launch Checklist

### Pre-Flight (per city)

```bash
deno run --allow-net --allow-env ekos/scripts/pilot/preflight-check.ts "Goa"
```

This checks: city data, staff phones, villa GPS, caretaker assignments, agent health, webhook reachability.

### Go-Live Monitoring

```bash
# Run every few hours during the first 48 hours
deno run --allow-net --allow-env ekos/scripts/pilot/monitor-health.ts
```

Shows: agent error rates, WhatsApp delivery %, attendance stats, SLA breaches, data freshness.

### City-by-City Rollout

```bash
# Check which cities are ready
deno run --allow-net --allow-env ekos/scripts/pilot/rollout-city.ts
# (no args → lists all cities)

# Check a specific city
deno run --allow-net --allow-env ekos/scripts/pilot/rollout-city.ts "Lonavala"
```

---

## Replit-Specific Notes

If deploying on Replit:

1. **Dashboard**: The Next.js app runs directly on Replit. Set env vars in Replit Secrets, then `npm run dev` (or `npm run build && npm start` for production).

2. **Supabase**: Use a hosted Supabase project (not local). Set the URL and keys in Replit Secrets.

3. **Edge Functions**: These run on Supabase's infrastructure, not Replit. Deploy them via the Supabase CLI (install in Replit shell: `npm i -g supabase`).

4. **Python scripts**: Replit has Python available. Run `pip install -r scripts/migrate/requirements.txt` in the shell.

5. **Deno test scripts**: Install Deno in Replit shell: `curl -fsSL https://deno.land/x/install/install.sh | sh`

6. **Port**: Replit exposes port 3000 by default, which matches Next.js dev server.

---

## Key Architecture Decisions

- **Edge Functions use the service role key** (not anon key) because agents need full DB access. RLS is enforced for dashboard users via the anon key + session.
- **All 10 agents are independent Edge Functions** triggered by pg_cron or DB triggers — they don't call each other except SCRIBE (called by webhook handler and review-sync).
- **WhatsApp routing** happens in `whatsapp-webhook/index.ts` based on `(message_type, user_role)` matrix. Each handler is a separate module.
- **Materialized views** (`mv_pulse_dashboard`, `mv_staff_performance`) are refreshed by PULSE agent — dashboard reads these for fast KPI loads.
- **i18n**: All WhatsApp messages go through `_shared/i18n.ts`. Caretakers get Hindi, managers get English, based on `staff.preferred_language`.

---

## Troubleshooting

| Problem | Check |
|---------|-------|
| Webhook not receiving messages | Verify DoubleTick webhook registration. Check Supabase Edge Function logs. |
| Agent returns 500 | Check `agent_runs` table for error details. Check Supabase function logs. |
| Dashboard shows no data | Verify `mv_pulse_dashboard` has rows. Run PULSE manually. Check SUPABASE_URL and keys. |
| Attendance not working | Verify staff phone matches `staff.phone`. Check time is 6-10 AM IST. Check geo-fence radius. |
| Voice notes failing | Verify `OPENAI_API_KEY` is set in function secrets. Check `voice-notes` storage bucket exists. |
| SCRIBE returns wrong category | Check `_shared/constants.ts` keyword lists. For Hindi, ensure Hinglish keywords are present. |
| MAESTRO not assigning | Verify `villa_assignments` exist. Check caretaker has `status=active` and attendance today. |
| Cron jobs not firing | Verify pg_cron extension enabled. Check `cron.job` table. Verify function URLs are correct. |
