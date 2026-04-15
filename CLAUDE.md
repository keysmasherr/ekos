# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) or any AI agent working with this repository.

## Project Overview

EKOS (Ekostay Intelligent Operations System) is a WhatsApp-first, multi-agent villa operations platform for Ekostay, an Indian villa hospitality company managing 150+ properties across 12 cities.

EKOS replaces a broken Zoho Creator + manual WhatsApp workflow with a unified system serving three tiers: founders (4), office staff (60), and field caretakers (250+).

**Status: All 32 build steps are complete.** See `TESTING_AND_DEPLOYMENT.md` for setup, testing, and launch instructions.

## Tech Stack

- **Frontend**: React / Next.js 14 (App Router, Tailwind CSS, Recharts) — deployed on Replit or Vercel
- **Backend/API**: Supabase Edge Functions (Deno/TypeScript) — 15 functions, 54 source files
- **Database**: Supabase PostgreSQL — 35+ tables, RLS, pg_cron, materialized views, 11 migrations
- **WhatsApp**: DoubleTick Public API (`https://public.doubletick.io`) — not raw Meta Cloud API
- **AI/NLP**: Claude API (Anthropic) — sentiment, categorization, voice note parsing, response drafting, insights
- **Voice Transcription**: OpenAI Whisper API (Hindi + English + Hinglish)
- **File Storage**: Supabase Storage (buckets: selfies, inspection-photos, documents, voice-notes)
- **External Integrations**: Ekostay Laravel API (read-only booking/revenue sync), Rannkly API (OTA reviews)

## Repository Structure

```
ekos/
├── supabase/
│   ├── migrations/          # 001-011: tables, indexes, RLS, views, triggers, cron, storage, vendor stats
│   └── functions/           # 15 Edge Functions
│       ├── _shared/         # supabase-client.ts, doubletick.ts, logger.ts, constants.ts, cors.ts, geo.ts, i18n.ts
│       ├── whatsapp-webhook/  # Main webhook + handlers/ (attendance, voice, location, caretaker-text, approval, owner, founder, unknown, precheckin)
│       ├── send-whatsapp/     # Outbound message sender (wraps DoubleTick API)
│       ├── transcribe/        # Whisper voice transcription with retry
│       ├── agent-sentinel/    # SLA breach + escalation + health drops + attendance gaps + review clusters
│       ├── agent-maestro/     # Auto-assignment: primary → backup → city pool → specialist → vendor
│       ├── agent-scribe/      # NLP: keyword-matcher → Claude fallback → actions (tickets/leave/supply)
│       ├── agent-guardian/    # SOP compliance scan → penalty generation
│       ├── agent-brief/       # Daily briefings + SOP checklist creation
│       ├── agent-nexus/       # Booking sync from Laravel + pre-checkin task creation
│       ├── agent-atlas/       # Villa health: 5-component weighted formula → history → alerts
│       ├── agent-pulse/       # Materialized view refresh (dashboard + staff performance)
│       ├── agent-oracle/      # Seasonal analysis + AMC checker + inventory predictor + Claude insights
│       ├── agent-coach/       # Performance calculator + Claude message generator + leaderboard
│       ├── generate-owner-report/  # Monthly homeowner villa reports
│       └── review-sync/       # OTA review sync from Rannkly + post-checkout surveys
├── dashboard/               # Next.js 14 app
│   └── src/
│       ├── app/             # App Router: login, dashboard/*, owner/*, access-denied
│       ├── components/      # ui/, dashboard/, maintenance/, staff/, villas/, admin/, operations-day/, inventory/, owner/, vendors/, quality/
│       ├── lib/             # supabase/client+server, auth/roles, hooks/use-auth+use-realtime
│       └── middleware.ts    # Auth redirect
├── scripts/
│   ├── migrate/             # Python pipeline: 12 importers + orchestrator + validator
│   ├── test/                # Deno test scripts: whatsapp-flows, agent-tests, performance-tests, rls-tests.sql
│   └── pilot/               # Launch ops: preflight-check, monitor-health, rollout-city
├── .env.example             # All required environment variables
├── CLAUDE.md                # This file
└── TESTING_AND_DEPLOYMENT.md  # Full setup, testing, and deployment guide
```

## Architecture Principles

1. **Deterministic-first, AI-second**: Routing, SLA, penalties, escalation use explicit typed rules in SQL. Claude API is invoked ONLY for unstructured language tasks (SCRIBE, ORACLE, COACH).
2. **WhatsApp-first**: 90% of interactions happen on WhatsApp via DoubleTick. The web dashboard is for leadership/managers only. Caretakers never use the dashboard.
3. **Event-driven**: Every state change emits an event. Agents subscribe to events (DB triggers) or run on pg_cron schedules — they do not poll.
4. **100% admin-configurable**: Every rule, SLA threshold, penalty amount, checklist item is CRUD-based. Zero hardcoding of business rules.
5. **Voice-first**: Hindi WhatsApp voice notes are auto-transcribed and processed. Field staff should never need to type.
6. **Multi-tenant from day 1**: All tables include `org_id` for future white-labeling.

## Agent Architecture (10 Agents)

Each agent is a Supabase Edge Function. Only 3 use AI (Claude API); the rest are pure deterministic logic.

| Agent | Trigger | AI? | Files | Purpose |
|-------|---------|-----|-------|---------|
| SENTINEL | pg_cron 15min | No | 5 | SLA breach detection, escalation chain, health drops, attendance gaps, review clusters |
| MAESTRO | DB trigger on ticket INSERT | No | 3 | Auto-assign tickets: primary → backup → city pool → specialist → vendor |
| SCRIBE | Webhook (inbound message) | **Yes** | 5 | Keyword match → Claude fallback → ticket/leave/supply creation, review analysis |
| GUARDIAN | pg_cron 11 PM IST | No | 3 | SOP compliance scan, penalty generation with auto-approve |
| ORACLE | pg_cron 6 AM IST | **Yes** | 5 | Seasonal demand, AMC alerts, inventory depletion, Claude AI insights |
| ATLAS | pg_cron 2 AM IST | No | 2 | Villa health score (5-component weighted formula), history, threshold alerts |
| NEXUS | pg_cron 30min | No | 3 | Booking sync from Laravel API, pre-checkin task creation, conflict detection |
| PULSE | pg_cron 5min | No | 1 | Refresh mv_pulse_dashboard (every run) + mv_staff_performance (daily) |
| COACH | pg_cron Mon 9 AM IST | **Yes** | 3 | Performance scores, Claude personalized messages, leaderboard, recognition |
| BRIEF | pg_cron 6 AM IST | No | 3 | Daily caretaker briefings (bookings, tickets, SOPs, inventory), SOP checklist creation |

## Database Schema

35+ tables in Supabase PostgreSQL. Key tables:

**Core**: `organizations`, `cities`, `staff`, `homeowners`, `villas`, `villa_assignments`
**Operations**: `bookings`, `maintenance_tickets`, `attendance`, `sop_checklists`, `inventory_audits`, `penalties`, `conversation_logs`, `operations_day`
**Config**: `penalty_rules`, `sop_templates`, `inventory_templates`, `vendors`, `approval_matrix`
**Support**: `agent_runs`, `villa_health_history`, `review_analysis`, `pre_checkin_tasks`, `leave_requests`, `restock_orders`, `broadcast_groups`, `notifications`

Two materialized views refreshed by PULSE: `mv_pulse_dashboard` (every 5 min) and `mv_staff_performance` (daily).

All pg_cron times are stored in UTC but designed for IST (UTC+5:30). Example: 6 AM IST = 0:30 AM UTC.

## WhatsApp Integration

- **Inbound webhook**: `whatsapp-webhook/index.ts` routes by `(message_type, user_role)` → 9 handler modules
- **Outbound**: `send-whatsapp/index.ts` wraps DoubleTick API; shared `doubletick.ts` has sendTemplate, sendText, sendInteractiveButtons, sendInteractiveList, sendImage, sendDocument, sendAudio
- **Handler routing**:
  - `image` (6-9 AM) + caretaker → `attendance.ts` (selfie + GPS + geo-fence)
  - `audio` + any staff → `voice.ts` (Whisper transcription → SCRIBE)
  - `location` + caretaker → `location.ts` (pair GPS with pending attendance)
  - `text` + caretaker → `caretaker-text.ts` (keyword intent detection)
  - `interactive` + manager → `approval.ts` (approve/reject/info buttons)
  - `text` + homeowner → `owner.ts` (block dates, revenue query, status, reports)
  - `text` + founder → `founder.ts` (portfolio queries via SCRIBE)
  - unknown sender → `unknown.ts` (registration prompt)
  - images outside attendance → `precheckin.ts` (checklist photo completion)
- **i18n**: `_shared/i18n.ts` has 37 message keys in Hindi + English. `getMessage(key, lang, vars)` for all outbound messages.
- **Templates**: 10 Meta-approved templates with Hindi/English variants defined in `i18n.ts`.

## Key Business Logic

- **SLA escalation chain**: L0 (assigned) → L1 (manager, +1hr) → L2 (city_head, +2hr) → L3 (founder, +4hr). SENTINEL checks every 15 min with 4-hour dedup.
- **Ticket priorities**: P1=2hr, P2=12hr, P3=48hr, P4=7day. SLA deadline auto-computed by DB trigger.
- **Cost approval matrix**: <500 INR caretaker, 500-5000 manager, 5000-25000 city_head, 25000+ founder. Configurable via admin panel.
- **Villa health score**: `0.35*maintenance + 0.20*guest_rating + 0.15*sop + 0.15*inventory + 0.15*caretaker_score`. Below 70=warning, 50=critical (alert city_head), 30=emergency (alert all founders).
- **Attendance**: Selfie + GPS within 500m geo-fence, 6-9 AM IST window. Late (9-10 AM) or absent (after 10 AM) triggers auto-fine via penalty_rules. SENTINEL sends 9 AM reminders and marks absent at 10 AM.
- **Maintenance categorization**: 13 keyword patterns (English + Hindi) in `constants.ts`. SCRIBE uses keyword match first (2+ hits = skip Claude), Claude API fallback for ambiguous text.
- **Pre-checkin**: NEXUS creates tasks 48 hours before check-in. Caretakers complete via sequential photo submissions. 6-hour escalation to manager, 2-hour to founders.

## RBAC Roles

`founder` > `city_head` > `regional_manager` > `team_lead` > `caretaker` / `housekeeping` / `maintenance_tech`. Plus `homeowner` and `vendor`.

Enforced via:
- **Server**: Supabase RLS policies scoped by villa_assignments and city
- **Client**: `lib/auth/roles.ts` controls sidebar menu items per role
- **Admin**: Only `founder` can create/edit config (penalty rules, templates, approval matrix)

## Dashboard Pages

| Route | Component | Purpose |
|-------|-----------|---------|
| `/dashboard` | Command Center | 8 KPIs, 4 charts, alert feed, quick actions, city filter, 60s auto-refresh |
| `/dashboard/maintenance` | Maintenance OS | Ticket list (filters: status/priority/SLA/city), create modal, detail slide-out |
| `/dashboard/staff` | Staff Management | Staff list + leaderboard, link to detail and attendance |
| `/dashboard/staff/[id]` | Staff Detail | Profile, performance chart, attendance calendar, penalty ledger |
| `/dashboard/staff/attendance` | Attendance Dashboard | Today's stats, absent staff list |
| `/dashboard/villas` | Villa Intelligence | Villa list with health bars, filters (status/health/city) |
| `/dashboard/villas/[id]` | Villa Detail | Health breakdown donut, 90-day history, property info, amenities, team, bookings, tickets |
| `/dashboard/operations-day` | Operations Day | Schedule list, create modal with auto-suggest dates |
| `/dashboard/operations-day/[id]` | Ops Day Detail | Tabbed: site inspection form (1-5 ratings + photos) / office backend form |
| `/dashboard/inventory` | Inventory | Per-villa inventory view, audit form, restock orders, damage log |
| `/dashboard/vendors` | Vendors | Vendor list, create/edit, detail with job history + cost analysis |
| `/dashboard/admin/*` | Admin Config | CRUD for penalty rules, SOP templates, inventory templates, approval matrix |
| `/owner` | Homeowner Portal | Villa overview, revenue chart (12mo), booking calendar, recent tickets |

## Environment Variables

```
SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY
DOUBLETICK_API_KEY, DOUBLETICK_WABA_NUMBER, DOUBLETICK_WEBHOOK_SECRET
ANTHROPIC_API_KEY, OPENAI_API_KEY
LARAVEL_API_BASE_URL, LARAVEL_API_KEY, RANNKLY_API_KEY
NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
```

## Common Commands

```bash
# Dashboard
cd dashboard && npm install && npm run dev     # http://localhost:3000

# Deploy Edge Functions
cd supabase && supabase functions deploy <name>

# Run migrations
cd supabase && supabase db push                # or run SQL files manually in order

# Seed data (defaults — no CSV needed)
cd scripts/migrate && pip install -r requirements.txt
python main.py --only 1   # org
python main.py --only 2   # cities
python main.py --only 9   # SOP templates
python main.py --only 10  # inventory template
python main.py --only 12  # penalty rules

# Test agents
curl -X POST $SUPABASE_URL/functions/v1/agent-pulse -H "Authorization: Bearer $SERVICE_KEY" -d '{}'

# Run test suites (requires Deno)
deno run --allow-net --allow-env scripts/test/agent-tests.ts
deno run --allow-net --allow-env scripts/test/whatsapp-flows.ts
deno run --allow-net --allow-env scripts/test/performance-tests.ts

# Pilot ops
deno run --allow-net --allow-env scripts/pilot/preflight-check.ts "Goa"
deno run --allow-net --allow-env scripts/pilot/monitor-health.ts
```

## When Modifying Code

- **Adding a new agent**: Create `supabase/functions/agent-<name>/index.ts`, add pg_cron job in a new migration, log runs to `agent_runs` table.
- **Adding a WhatsApp handler**: Create in `whatsapp-webhook/handlers/`, import in `whatsapp-webhook/index.ts`, add routing case.
- **Adding a dashboard page**: Create in `dashboard/src/app/dashboard/<route>/page.tsx`, add to `MENU_ITEMS` in `lib/auth/roles.ts`.
- **Adding a message**: Add key to `MessageKey` type and both `hi`/`en` objects in `_shared/i18n.ts`.
- **Adding a table**: Create a new migration file (`012_xxx.sql`), add RLS policies, update relevant agents.
- **Modifying business rules**: Change in admin panel (penalty rules, SOP templates, approval matrix) — agents read fresh config each run. No code changes needed.
- **Edge Functions use `SUPABASE_SERVICE_ROLE_KEY`** (bypasses RLS). Dashboard uses anon key + session (RLS enforced).
- **All agents log to `agent_runs`** table with status, records_processed, and metadata JSONB. Check this table first when debugging.
