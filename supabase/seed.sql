-- Seed Data for EKOS
-- Default organization, cities, penalty rules, approval matrix, sample templates

-- Organization
INSERT INTO organizations (id, name, slug, settings) VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Ekostay',
  'ekostay',
  '{"timezone": "Asia/Kolkata", "currency": "INR", "attendance_window_start": "06:00", "attendance_window_end": "09:00", "attendance_late_cutoff": "10:00", "default_geo_fence_radius_m": 500}'
);

-- 12 Cities
INSERT INTO cities (id, org_id, name, region) VALUES
  ('c0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Lonavala', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Alibaug', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Goa', 'Goa'),
  ('c0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Igatpuri', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001', 'Karjat', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000001', 'Mahabaleshwar', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000001', 'Matheran', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000001', 'Panchgani', 'Maharashtra'),
  ('c0000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000001', 'Nashik', 'Maharashtra'),
  ('c0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', 'Kasauli', 'Himachal Pradesh'),
  ('c0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000001', 'Shimla', 'Himachal Pradesh'),
  ('c0000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000001', 'Manali', 'Himachal Pradesh');

-- Default Penalty Rules
INSERT INTO penalty_rules (org_id, name, trigger_event, condition, penalty_type, amount, auto_approve_threshold) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Late Attendance Fine', 'attendance_late', '{"min_delay_minutes": 0}', 'fine', 200, 500),
  ('00000000-0000-0000-0000-000000000001', 'Absent Without Leave', 'attendance_absent', '{}', 'fine', 500, 500),
  ('00000000-0000-0000-0000-000000000001', 'SOP Items Missed', 'sop_missed', '{"min_items_missed": 1}', 'fine', 500, 500),
  ('00000000-0000-0000-0000-000000000001', 'Guest Cleanliness Complaint', 'guest_complaint', '{"category": "cleaning"}', 'fine', 1000, 500),
  ('00000000-0000-0000-0000-000000000001', 'Property Damage', 'damage_caused', '{}', 'fine', 0, 0);

-- Default Approval Matrix
INSERT INTO approval_matrix (org_id, approval_type, min_amount, max_amount, approver_role, auto_approve) VALUES
  ('00000000-0000-0000-0000-000000000001', 'maintenance_cost', 0, 500, 'caretaker', true),
  ('00000000-0000-0000-0000-000000000001', 'maintenance_cost', 500, 5000, 'regional_manager', false),
  ('00000000-0000-0000-0000-000000000001', 'maintenance_cost', 5000, 25000, 'city_head', false),
  ('00000000-0000-0000-0000-000000000001', 'maintenance_cost', 25000, NULL, 'founder', false),
  ('00000000-0000-0000-0000-000000000001', 'penalty', 0, 500, 'regional_manager', true),
  ('00000000-0000-0000-0000-000000000001', 'penalty', 500, NULL, 'city_head', false),
  ('00000000-0000-0000-0000-000000000001', 'vendor_payment', 0, 5000, 'regional_manager', false),
  ('00000000-0000-0000-0000-000000000001', 'vendor_payment', 5000, NULL, 'city_head', false),
  ('00000000-0000-0000-0000-000000000001', 'leave', 0, NULL, 'regional_manager', false);

-- Sample SOP Template: Pool Villa Daily
INSERT INTO sop_templates (org_id, name, property_type, frequency, items) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Pool Villa Daily SOP', 'villa', 'daily', '[
    {"id": "sop_001", "name": "Pool chemical check", "description": "Check pH and chlorine levels", "photo_required": true, "category": "maintenance"},
    {"id": "sop_002", "name": "Pool skimming", "description": "Skim debris from pool surface", "photo_required": true, "category": "cleaning"},
    {"id": "sop_003", "name": "Common area sweep", "description": "Sweep and mop all common areas", "photo_required": true, "category": "cleaning"},
    {"id": "sop_004", "name": "Bathroom sanitization", "description": "Clean and sanitize all bathrooms", "photo_required": true, "category": "cleaning"},
    {"id": "sop_005", "name": "Garden watering", "description": "Water all plants and check garden", "photo_required": false, "category": "maintenance"},
    {"id": "sop_006", "name": "AC filter check", "description": "Check AC filters, clean if dusty", "photo_required": false, "category": "maintenance"},
    {"id": "sop_007", "name": "WiFi router check", "description": "Verify WiFi is working, restart if needed", "photo_required": false, "category": "maintenance"},
    {"id": "sop_008", "name": "Linen inspection", "description": "Check beds are made, towels are fresh", "photo_required": true, "category": "guest-prep"}
  ]'),
  ('00000000-0000-0000-0000-000000000001', 'Standard Villa Daily SOP', 'villa', 'daily', '[
    {"id": "sop_101", "name": "Common area sweep", "description": "Sweep and mop all common areas", "photo_required": true, "category": "cleaning"},
    {"id": "sop_102", "name": "Bathroom sanitization", "description": "Clean and sanitize all bathrooms", "photo_required": true, "category": "cleaning"},
    {"id": "sop_103", "name": "Garden watering", "description": "Water all plants and check garden", "photo_required": false, "category": "maintenance"},
    {"id": "sop_104", "name": "AC filter check", "description": "Check AC filters, clean if dusty", "photo_required": false, "category": "maintenance"},
    {"id": "sop_105", "name": "WiFi router check", "description": "Verify WiFi is working", "photo_required": false, "category": "maintenance"},
    {"id": "sop_106", "name": "Linen inspection", "description": "Check beds are made, towels fresh", "photo_required": true, "category": "guest-prep"}
  ]');

-- Sample Inventory Template
INSERT INTO inventory_templates (org_id, name, items) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Standard Villa Inventory', '[
    {"id": "inv_001", "name": "Bath towels", "category": "linen", "base_qty": 2, "multiplier_field": "bedroom_count", "min_threshold": 4},
    {"id": "inv_002", "name": "Hand towels", "category": "linen", "base_qty": 2, "multiplier_field": "bedroom_count", "min_threshold": 4},
    {"id": "inv_003", "name": "Bed sheets (sets)", "category": "linen", "base_qty": 2, "multiplier_field": "bedroom_count", "min_threshold": 2},
    {"id": "inv_004", "name": "Pillows", "category": "linen", "base_qty": 2, "multiplier_field": "bedroom_count", "min_threshold": 4},
    {"id": "inv_005", "name": "Toilet paper rolls", "category": "toiletries", "base_qty": 2, "multiplier_field": "bedroom_count", "min_threshold": 6},
    {"id": "inv_006", "name": "Hand soap", "category": "toiletries", "base_qty": 1, "multiplier_field": "bedroom_count", "min_threshold": 3},
    {"id": "inv_007", "name": "Shampoo bottles", "category": "toiletries", "base_qty": 1, "multiplier_field": "bedroom_count", "min_threshold": 3},
    {"id": "inv_008", "name": "Dish soap", "category": "kitchen", "base_qty": 1, "multiplier_field": "none", "min_threshold": 2},
    {"id": "inv_009", "name": "Garbage bags (pack)", "category": "cleaning", "base_qty": 1, "multiplier_field": "none", "min_threshold": 2},
    {"id": "inv_010", "name": "Floor cleaner", "category": "cleaning", "base_qty": 1, "multiplier_field": "none", "min_threshold": 1},
    {"id": "inv_011", "name": "Bathroom cleaner", "category": "cleaning", "base_qty": 1, "multiplier_field": "none", "min_threshold": 1},
    {"id": "inv_012", "name": "Light bulbs (spare)", "category": "maintenance", "base_qty": 2, "multiplier_field": "none", "min_threshold": 2}
  ]');
