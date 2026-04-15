// SLA hours by ticket priority
export const SLA_HOURS: Record<string, number> = {
  P1: 2,
  P2: 12,
  P3: 48,
  P4: 168, // 7 days
};

// Escalation chain: level -> role
export const ESCALATION_CHAIN = [
  { level: 0, target: "assigned", delayHours: 0 },
  { level: 1, target: "manager", delayHours: 1 },
  { level: 2, target: "city_head", delayHours: 2 },
  { level: 3, target: "founder", delayHours: 4 },
] as const;

// 13 maintenance categories
export const MAINTENANCE_CATEGORIES = [
  "electrical",
  "plumbing",
  "pool",
  "ac",
  "paint",
  "garden",
  "pest",
  "furniture",
  "cleaning",
  "appliances",
  "linen",
  "structural",
  "other",
] as const;

export type MaintenanceCategory = (typeof MAINTENANCE_CATEGORIES)[number];

// Category keyword patterns for SCRIBE (English + Hindi)
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  electrical: [
    "wire", "switch", "bulb", "light", "fan", "mcb", "inverter", "fuse",
    "bijli", "current", "pankha", "tubelight",
  ],
  plumbing: [
    "pipe", "tap", "leak", "drain", "flush", "geyser", "water", "toilet",
    "nalkaa", "nal", "pani", "bahna", "commode",
  ],
  pool: [
    "pool", "chlorine", "pump", "filter", "jacuzzi", "swimming",
  ],
  ac: [
    "ac", "air conditioner", "split", "cooling", "compressor", "hvac",
    "thanda", "a.c.",
  ],
  paint: [
    "paint", "wall", "crack", "damp", "seepage", "whitewash",
    "rang", "deewar", "daraar", "nami",
  ],
  garden: [
    "garden", "plant", "lawn", "tree", "hedge", "landscaping",
    "bagicha", "paudha", "ghaas",
  ],
  pest: [
    "pest", "termite", "cockroach", "ant", "mosquito", "rat", "fumigation",
    "keeda", "makoda", "chuha", "machhar",
  ],
  furniture: [
    "chair", "table", "bed", "sofa", "mattress", "cupboard", "door",
    "window frame", "wardrobe", "kursi", "palang", "darwaza", "almari",
  ],
  cleaning: [
    "clean", "stain", "mold", "dust", "sanitize", "deep clean", "dirty",
    "safai", "saaf", "ganda", "dhulai", "jhaadu",
  ],
  appliances: [
    "tv", "refrigerator", "microwave", "washing machine", "dishwasher",
    "oven", "fridge", "mixer", "grinder",
  ],
  linen: [
    "towel", "bedsheet", "pillow", "curtain", "blanket",
    "tauliya", "chaadar", "takiya", "parda", "kambal",
  ],
  structural: [
    "roof", "wall", "floor", "tile", "plaster", "foundation", "column",
    "chhat", "zameen", "nींv",
  ],
};

// Ticket priorities
export const PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export type Priority = (typeof PRIORITIES)[number];

// Staff roles
export const STAFF_ROLES = [
  "founder",
  "city_head",
  "regional_manager",
  "team_lead",
  "caretaker",
  "housekeeping",
  "maintenance_tech",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

// Attendance window (IST hours)
export const ATTENDANCE = {
  WINDOW_START_HOUR: 6,
  WINDOW_END_HOUR: 9,
  LATE_CUTOFF_HOUR: 10,
  GEO_FENCE_DEFAULT_M: 500,
};

// Villa health score weights
export const HEALTH_WEIGHTS = {
  maintenance_compliance: 0.35,
  guest_rating: 0.2,
  sop_compliance: 0.15,
  inventory_health: 0.15,
  caretaker_score: 0.15,
};

// Deduplication window for SENTINEL alerts
export const ALERT_DEDUP_HOURS = 4;
