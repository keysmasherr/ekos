-- 005: Indexes
-- Performance indexes for agent queries and dashboard

-- Multi-tenant indexes (org_id on all major tables)
CREATE INDEX idx_cities_org ON cities(org_id);
CREATE INDEX idx_staff_org ON staff(org_id);
CREATE INDEX idx_homeowners_org ON homeowners(org_id);
CREATE INDEX idx_villas_org ON villas(org_id);
CREATE INDEX idx_bookings_org ON bookings(org_id);
CREATE INDEX idx_maintenance_tickets_org ON maintenance_tickets(org_id);
CREATE INDEX idx_attendance_org ON attendance(org_id);
CREATE INDEX idx_penalties_org ON penalties(org_id);
CREATE INDEX idx_conversation_logs_org ON conversation_logs(org_id);

-- SENTINEL: SLA breach detection
CREATE INDEX idx_tickets_status_sla ON maintenance_tickets(status, sla_deadline)
  WHERE status IN ('open', 'assigned', 'in_progress');
CREATE INDEX idx_tickets_sla_breached ON maintenance_tickets(sla_breached, escalation_level)
  WHERE sla_breached = true;

-- Dashboard: tickets by villa
CREATE INDEX idx_tickets_villa_status ON maintenance_tickets(villa_id, status);

-- MAESTRO: assignment lookups
CREATE INDEX idx_villa_assignments_villa_role ON villa_assignments(villa_id, role);
CREATE INDEX idx_villa_assignments_staff ON villa_assignments(staff_id);
CREATE INDEX idx_tickets_assigned_status ON maintenance_tickets(assigned_to, status);

-- Attendance: daily lookup
-- UNIQUE constraint already creates index on (staff_id, date)
CREATE INDEX idx_attendance_date ON attendance(date);
CREATE INDEX idx_attendance_status ON attendance(date, status);

-- Bookings: pre-checkin queries
CREATE INDEX idx_bookings_villa_checkin ON bookings(villa_id, check_in);
CREATE INDEX idx_bookings_checkin ON bookings(check_in) WHERE status = 'confirmed';
-- UNIQUE constraint on laravel_booking_id already creates index

-- Conversation logs: message history
CREATE INDEX idx_convo_phone_time ON conversation_logs(phone, created_at DESC);
CREATE INDEX idx_convo_doubletick_id ON conversation_logs(doubletick_message_id);
CREATE INDEX idx_convo_unprocessed ON conversation_logs(processed, created_at)
  WHERE processed = false;

-- Penalties: staff performance
CREATE INDEX idx_penalties_staff_time ON penalties(staff_id, created_at);
CREATE INDEX idx_penalties_status ON penalties(status) WHERE status = 'pending';

-- SOP checklists: GUARDIAN daily scan
CREATE INDEX idx_sop_villa_date ON sop_checklists(villa_id, date);
CREATE INDEX idx_sop_staff_date ON sop_checklists(staff_id, date);
CREATE INDEX idx_sop_incomplete ON sop_checklists(date, completion_pct)
  WHERE completion_pct < 100;

-- Villa health: trend queries
CREATE INDEX idx_health_history_villa_date ON villa_health_history(villa_id, date DESC);

-- Villas: health score monitoring
CREATE INDEX idx_villas_health ON villas(health_score);
CREATE INDEX idx_villas_city ON villas(city_id, status);

-- Staff: role and city lookups
CREATE INDEX idx_staff_role ON staff(role);
CREATE INDEX idx_staff_city ON staff(city_id);
CREATE INDEX idx_staff_phone ON staff(phone);

-- Notifications: unread
CREATE INDEX idx_notifications_recipient ON notifications(recipient_id, read, created_at DESC);

-- Review analysis: sentiment monitoring
CREATE INDEX idx_reviews_villa_sentiment ON review_analysis(villa_id, sentiment, created_at);

-- Agent runs: monitoring
CREATE INDEX idx_agent_runs_name_time ON agent_runs(agent_name, started_at DESC);

-- Vendors: auto-assignment ranking
CREATE INDEX idx_vendors_active ON vendors(active) WHERE active = true;

-- Pre-checkin tasks
CREATE INDEX idx_precheckin_booking ON pre_checkin_tasks(booking_id);
CREATE INDEX idx_precheckin_status ON pre_checkin_tasks(status, created_at);

-- Operations day
CREATE INDEX idx_opsday_villa_date ON operations_day(villa_id, scheduled_date);
