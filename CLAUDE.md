# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

EKOS (Ekostay Intelligent Operations System) is a WhatsApp-first, multi-agent villa operations platform for Ekostay, an Indian villa hospitality company managing 150+ properties across 12 cities. The full specification lives in `EKOS_Complete_System_Spec.docx`.

EKOS replaces a broken Zoho Creator + manual WhatsApp workflow with a unified system serving three tiers: founders (4), office staff (60), and field caretakers (250+).

## Tech Stack

- **Frontend**: React / Next.js (deployed on Replit or Vercel)
- **Backend/API**: Supabase Edge Functions (Deno/TypeScript)
- **Database**: Supabase PostgreSQL with RLS, pg_cron, materialized views
- **WhatsApp**: DoubleTick Public API (`https://public.doubletick.io`) — not raw Meta Cloud API
- **AI/NLP**: Claude API (Anthropic) — sentiment, categorization, voice note parsing, response drafting
- **Voice Transcription**: OpenAI Whisper API or Deepgram (Hindi + English)
- **File Storage**: Supabase Storage (buckets: selfies, inspection-photos, documents, voice-notes)
- **External Integrations**: Ekostay Laravel API (read-only booking/revenue sync), Rannkly API (OTA reviews)

## Architecture Principles

1. **Deterministic-first, AI-second**: Routing, SLA, penalties, escalation use explicit typed rules in SQL. Claude API is invoked ONLY for unstructured language tasks (SCRIBE, ORACLE, COACH agents).
2. **WhatsApp-first**: 90% of interactions happen on WhatsApp via DoubleTick. The web dashboard is for leadership/managers only. Caretakers never use the dashboard.
3. **Event-driven**: Every state change emits an event. Agents subscribe to events (DB triggers) or run on pg_cron schedules — they do not poll.
4. **100% admin-configurable**: Every rule, SLA threshold, penalty amount, checklist item is CRUD-based. Zero hardcoding of business rules.
5. **Voice-first**: Hindi WhatsApp voice notes are auto-transcribed and processed. Field staff should never need to type.
6. **Multi-tenant from day 1**: All tables include `org_id` for future white-labeling.

## Agent Architecture (10 Agents)

Each agent is a Supabase Edge Function. Only 3 use AI (Claude API); the rest are pure deterministic logic.

| Agent | Trigger | AI? | Purpose |
|-------|---------|-----|---------|
| SENTINEL | pg_cron 15min | No | SLA breach detection, anomaly alerts, escalation chain |
| MAESTRO | DB trigger on ticket INSERT | No | Auto-assign tickets to staff/vendors by workload + skills |
| SCRIBE | Webhook (inbound message) | **Yes** | Voice transcription, text categorization, sentiment, review drafting |
| GUARDIAN | pg_cron 11 PM | No | SOP compliance scan, auto-generate fines |
| ORACLE | pg_cron 6 AM | **Yes** | Predictive analytics from 4-year historical data |
| ATLAS | pg_cron 2 AM | No | Villa health score computation (weighted formula) |
| NEXUS | pg_cron 30min | No | Booking sync from Laravel API, pre-checkin task creation |
| PULSE | pg_cron 5min | No | Refresh materialized views for dashboard |
| COACH | pg_cron Mon 9 AM | **Yes** | Weekly personalized performance messages to staff |
| BRIEF | pg_cron 6 AM | No | Daily caretaker briefing (bookings, tickets, SOPs, inventory) |

## Database Schema

35+ tables in Supabase PostgreSQL. Key tables: `organizations`, `cities`, `villas`, `staff`, `villa_assignments`, `homeowners`, `bookings`, `maintenance_tickets`, `attendance`, `sop_checklists`, `inventory_audits`, `penalties`, `conversation_logs`, `operations_day`, `penalty_rules`, `sop_templates`, `inventory_templates`, `vendors`, `approval_matrix`.

Two materialized views refreshed by PULSE: `mv_pulse_dashboard` (every 5 min) and `mv_staff_performance` (daily).

All pg_cron times are stored in UTC but designed for IST (UTC+5:30). Example: 6 AM IST = 0:30 AM UTC.

## DoubleTick WhatsApp Integration

- **Auth**: Header `Authorization: key {DOUBLETICK_API_KEY}`
- **Outbound**: Template messages, text, interactive buttons, lists, images, documents, audio, video, location
- **Inbound**: Webhook at `/functions/v1/whatsapp-webhook` receives all message types
- **Message routing**: Inbound messages are routed by `(message_type, user_role)` — e.g., image+GPS from caretaker goes to AttendanceHandler, audio from caretaker goes to VoiceHandler (Whisper transcription + SCRIBE)
- **Broadcast groups**: Per-city caretakers, all-managers, all-founders, per-villa teams, per-city vendors
- **Templates**: 10 pre-approved Meta templates (see spec section 12). Hindi for caretakers, English for managers/owners.

## Key Business Logic

- **SLA escalation chain**: L0 (assigned) -> L1 (manager, +1hr) -> L2 (city_head, +2hr) -> L3 (founder, +4hr). SENTINEL checks every 15 min.
- **Ticket priorities**: P1=2hr, P2=12hr, P3=48hr, P4=7day
- **Cost approval matrix**: <500 INR caretaker, 500-5000 manager, 5000-25000 city_head, 25000+ founder
- **Villa health score**: `0.35*maintenance + 0.20*guest_rating + 0.15*sop + 0.15*inventory + 0.15*caretaker_score`. Below 70=warning, 50=critical, 30=emergency.
- **Attendance**: Selfie + GPS within 500m geo-fence, 6-9 AM window. Late/absent triggers auto-fine via penalty_rules.
- **Maintenance categorization**: 13 keyword patterns (electrical, plumbing, pool, ac, paint, garden, pest, furniture, cleaning, appliances, linen, structural, other). SCRIBE uses keyword match first, Claude API fallback.

## RBAC Roles

`founder` > `city_head` > `regional_manager` > `team_lead` > `caretaker` / `housekeeping` / `maintenance_tech`. Plus `homeowner` and `vendor`. Enforced via Supabase RLS policies scoped by villa_assignments and city.

## Environment Variables

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `DOUBLETICK_API_KEY`, `DOUBLETICK_WABA_NUMBER`, `DOUBLETICK_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `LARAVEL_API_BASE_URL`, `LARAVEL_API_KEY`, `RANNKLY_API_KEY`

## Build Sequence (from spec)

Week 1: Supabase schema + RLS + pg_cron + Edge Function scaffolds + WhatsApp webhook + attendance flow + voice pipeline + data migration (CSV/Excel/Laravel).
Week 2: Core agents (SENTINEL, MAESTRO, SCRIBE, GUARDIAN) then support agents (ATLAS, BRIEF, PULSE, NEXUS) then intelligence agents (ORACLE, COACH).
Week 3: Next.js dashboard (Command Center, Maintenance OS, Staff Mgmt, Villa Intelligence, Admin Config) + Operations Day + Inventory + Homeowner portal + Vendor mgmt.
Week 4: Integration testing + Hindi localization + 5-villa pilot + rollout.
