-- 003: Configuration Tables
-- Approval Matrix (penalty_rules, sop_templates, inventory_templates, vendors
-- already created in 001/002 due to FK ordering)

-- Approval Matrix
CREATE TABLE approval_matrix (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  approval_type TEXT NOT NULL CHECK (approval_type IN (
    'maintenance_cost', 'penalty', 'leave', 'vendor_payment'
  )),
  min_amount DECIMAL(10,2) DEFAULT 0,
  max_amount DECIMAL(10,2),
  approver_role TEXT NOT NULL CHECK (approver_role IN (
    'caretaker', 'regional_manager', 'city_head', 'founder'
  )),
  auto_approve BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
