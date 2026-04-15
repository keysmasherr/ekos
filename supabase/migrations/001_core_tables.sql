-- 001: Core Tables
-- Organizations, Cities, Staff, Homeowners, Villas, Villa Assignments

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Organizations
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Cities
CREATE TABLE cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  region TEXT,
  city_head_id UUID, -- FK added after staff table exists
  timezone TEXT DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Staff
CREATE TABLE staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN (
    'founder', 'city_head', 'regional_manager', 'team_lead',
    'caretaker', 'housekeeping', 'maintenance_tech'
  )),
  city_id UUID REFERENCES cities(id),
  reports_to UUID REFERENCES staff(id),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended', 'on_leave')),
  performance_score DECIMAL(5,2) DEFAULT 50.00,
  joined_date DATE,
  preferred_language TEXT DEFAULT 'hi' CHECK (preferred_language IN ('hi', 'en')),
  doubletick_contact_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Now add the deferred FK from cities to staff
ALTER TABLE cities
  ADD CONSTRAINT fk_cities_city_head
  FOREIGN KEY (city_head_id) REFERENCES staff(id);

-- Homeowners
CREATE TABLE homeowners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  communication_preference TEXT DEFAULT 'whatsapp' CHECK (communication_preference IN ('whatsapp', 'email', 'both')),
  report_frequency TEXT DEFAULT 'monthly' CHECK (report_frequency IN ('weekly', 'monthly')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- SOP Templates (created before villas so FK works)
CREATE TABLE sop_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  property_type TEXT,
  frequency TEXT CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  items JSONB DEFAULT '[]',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Inventory Templates (created before villas so FK works)
CREATE TABLE inventory_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  items JSONB DEFAULT '[]',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Villas
CREATE TABLE villas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  city_id UUID NOT NULL REFERENCES cities(id),
  address TEXT,
  latitude DECIMAL(10,8),
  longitude DECIMAL(11,8),
  bedroom_count INT DEFAULT 1,
  property_type TEXT DEFAULT 'villa' CHECK (property_type IN ('villa', 'cottage', 'apartment', 'farmhouse')),
  amenities JSONB DEFAULT '[]',
  homeowner_id UUID REFERENCES homeowners(id),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'onboarding')),
  onboarding_date DATE,
  ota_listing_ids JSONB DEFAULT '{}',
  health_score DECIMAL(5,2) DEFAULT 70.00,
  geo_fence_radius_m INT DEFAULT 500,
  sop_template_id UUID REFERENCES sop_templates(id),
  inventory_template_id UUID REFERENCES inventory_templates(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Villa Assignments
CREATE TABLE villa_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  villa_id UUID NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('primary_caretaker', 'backup_caretaker', 'manager')),
  assigned_from DATE DEFAULT CURRENT_DATE,
  assigned_until DATE,
  created_at TIMESTAMPTZ DEFAULT now()
);
