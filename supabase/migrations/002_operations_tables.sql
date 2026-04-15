-- 002: Operations Tables
-- Bookings, Maintenance Tickets, Attendance, SOP Checklists,
-- Inventory Audits, Penalties, Conversation Logs, Operations Day

-- Vendors (needed as FK target for maintenance_tickets)
CREATE TABLE vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  categories JSONB DEFAULT '[]',
  cities JSONB DEFAULT '[]',
  avg_response_hours DECIMAL(5,2) DEFAULT 0,
  avg_cost DECIMAL(10,2) DEFAULT 0,
  rating DECIMAL(3,2) DEFAULT 3.00,
  total_jobs INT DEFAULT 0,
  sla_compliance_pct DECIMAL(5,2) DEFAULT 100.00,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Bookings
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  guest_name TEXT,
  guest_phone TEXT,
  check_in TIMESTAMPTZ NOT NULL,
  check_out TIMESTAMPTZ NOT NULL,
  source TEXT CHECK (source IN ('airbnb', 'booking', 'mmt', 'direct', 'website', 'other')),
  status TEXT DEFAULT 'confirmed' CHECK (status IN (
    'confirmed', 'cancelled', 'checked_in', 'checked_out', 'no_show'
  )),
  total_amount DECIMAL(10,2) DEFAULT 0,
  guest_count INT DEFAULT 1,
  special_requests TEXT,
  laravel_booking_id TEXT UNIQUE,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Penalty Rules (needed as FK target for penalties)
CREATE TABLE penalty_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_event TEXT NOT NULL CHECK (trigger_event IN (
    'attendance_late', 'attendance_absent', 'sop_missed',
    'guest_complaint', 'damage_caused', 'custom'
  )),
  condition JSONB DEFAULT '{}',
  penalty_type TEXT NOT NULL CHECK (penalty_type IN ('fine', 'warning', 'suspension')),
  amount DECIMAL(10,2) DEFAULT 0,
  auto_approve_threshold DECIMAL(10,2) DEFAULT 500,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Penalties
CREATE TABLE penalties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  villa_id UUID REFERENCES villas(id),
  rule_id UUID REFERENCES penalty_rules(id),
  type TEXT NOT NULL CHECK (type IN ('fine', 'warning', 'suspension', 'bonus')),
  amount DECIMAL(10,2) DEFAULT 0,
  reason TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  approved_by UUID REFERENCES staff(id),
  auto_generated BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Maintenance Tickets
CREATE TABLE maintenance_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  title TEXT,
  description TEXT,
  category TEXT CHECK (category IN (
    'electrical', 'plumbing', 'pool', 'ac', 'paint', 'garden',
    'pest', 'furniture', 'cleaning', 'appliances', 'linen',
    'structural', 'other'
  )),
  priority TEXT DEFAULT 'P3' CHECK (priority IN ('P1', 'P2', 'P3', 'P4')),
  status TEXT DEFAULT 'open' CHECK (status IN (
    'open', 'assigned', 'in_progress', 'pending_approval',
    'resolved', 'closed', 'escalated'
  )),
  reported_by UUID REFERENCES staff(id),
  assigned_to UUID REFERENCES staff(id),
  vendor_id UUID REFERENCES vendors(id),
  sla_deadline TIMESTAMPTZ,
  sla_breached BOOLEAN DEFAULT false,
  escalation_level INT DEFAULT 0 CHECK (escalation_level BETWEEN 0 AND 3),
  material_cost DECIMAL(10,2) DEFAULT 0,
  labor_cost DECIMAL(10,2) DEFAULT 0,
  vendor_cost DECIMAL(10,2) DEFAULT 0,
  approval_status TEXT DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES staff(id),
  photos JSONB DEFAULT '[]',
  source TEXT CHECK (source IN (
    'whatsapp_voice', 'whatsapp_text', 'dashboard', 'agent',
    'guest_feedback', 'operations_day', 'migration'
  )),
  source_message_id TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Attendance
CREATE TABLE attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  villa_id UUID REFERENCES villas(id),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  check_in_time TIMESTAMPTZ,
  check_out_time TIMESTAMPTZ,
  selfie_url TEXT,
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  geo_verified BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'present' CHECK (status IN ('present', 'late', 'absent', 'leave_approved')),
  auto_fine_id UUID REFERENCES penalties(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(staff_id, date)
);

-- SOP Checklists
CREATE TABLE sop_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  template_id UUID REFERENCES sop_templates(id),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  frequency TEXT CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  items JSONB DEFAULT '[]',
  completion_pct DECIMAL(5,2) DEFAULT 0,
  verified_by UUID REFERENCES staff(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Inventory Audits
CREATE TABLE inventory_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  audited_by UUID NOT NULL REFERENCES staff(id),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  items JSONB DEFAULT '[]',
  discrepancy_count INT DEFAULT 0,
  restock_order_id UUID,
  type TEXT DEFAULT 'monthly_audit' CHECK (type IN ('monthly_audit', 'pre_checkin', 'operations_day')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Conversation Logs
CREATE TABLE conversation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  message_type TEXT CHECK (message_type IN (
    'text', 'image', 'audio', 'video', 'document',
    'interactive', 'template', 'location'
  )),
  content JSONB DEFAULT '{}',
  doubletick_message_id TEXT,
  delivery_status TEXT DEFAULT 'sent' CHECK (delivery_status IN ('sent', 'delivered', 'read', 'failed')),
  context TEXT,
  staff_id UUID REFERENCES staff(id),
  villa_id UUID REFERENCES villas(id),
  processed BOOLEAN DEFAULT false,
  processed_by TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Operations Day
CREATE TABLE operations_day (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  scheduled_date DATE NOT NULL,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  frontend_form JSONB DEFAULT '{}',
  backend_form JSONB DEFAULT '{}',
  frontend_completed BOOLEAN DEFAULT false,
  backend_completed BOOLEAN DEFAULT false,
  completed_by UUID REFERENCES staff(id),
  follow_up_tickets JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now()
);
