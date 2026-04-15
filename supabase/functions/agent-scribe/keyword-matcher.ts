/**
 * SCRIBE Keyword Matcher — deterministic NLP (Step 1, no AI).
 * Extracts intent, category, and urgency from text using keyword patterns.
 */

import { CATEGORY_KEYWORDS, type MaintenanceCategory } from "../_shared/constants.ts";

export interface KeywordMatchResult {
  intent: string;
  category: MaintenanceCategory | "none";
  urgency: "low" | "medium" | "high" | "critical";
  confidence: "high" | "medium" | "low";
  keywordHits: number;
}

// Intent keyword patterns (English + Hindi)
const INTENT_KEYWORDS: Record<string, string[]> = {
  maintenance_report: [
    "repair", "broken", "fix", "issue", "problem", "not working", "damaged",
    "kharab", "toota", "toot", "band", "tamir", "theek karo",
  ],
  leave_request: [
    "leave", "chutti", "off", "absent", "holiday", "sick",
    "bimar", "aaj nahi", "kal nahi",
  ],
  supply_request: [
    "stock", "item", "supplies", "restock", "saman", "khatam", "finished",
    "order", "chahiye", "nahi hai", "supply",
  ],
  attendance_query: [
    "attendance", "hazir", "present", "absent kitne",
    "aaj kaun aaya", "haazir", "haazri",
  ],
  complaint: [
    "complaint", "guest angry", "guest complaining", "shikayat",
    "guest upset", "review bad", "poor service",
  ],
  appreciation: [
    "good job", "well done", "thank", "great", "excellent", "appreciate",
    "bahut accha", "shandaar", "zabardast",
  ],
};

// Urgency keywords
const URGENCY_KEYWORDS: Record<string, string[]> = {
  critical: [
    "urgent", "emergency", "fire", "flood", "gas leak", "guest complaining",
    "turant", "abhi", "jaldi", "fauran", "khatra",
  ],
  high: [
    "broken", "not working", "band", "leaked", "leak", "no water", "no power",
    "damaged", "toot gaya", "band pad gaya",
  ],
  low: [
    "minor", "small", "chhota", "jab time mile", "when free", "routine",
  ],
};

/**
 * Run deterministic keyword matching on text.
 * Returns match result with confidence level.
 */
export function matchKeywords(text: string): KeywordMatchResult {
  const lower = text.toLowerCase();

  // Detect intent
  let bestIntent = "general";
  let bestIntentHits = 0;
  for (const [intent, keywords] of Object.entries(INTENT_KEYWORDS)) {
    const hits = keywords.filter((kw) => lower.includes(kw)).length;
    if (hits > bestIntentHits) {
      bestIntentHits = hits;
      bestIntent = intent;
    }
  }

  // Detect maintenance category
  let bestCategory: MaintenanceCategory | "none" = "none";
  let bestCatHits = 0;
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const hits = keywords.filter((kw) => lower.includes(kw)).length;
    if (hits > bestCatHits) {
      bestCatHits = hits;
      bestCategory = category as MaintenanceCategory;
    }
  }

  // If we found a maintenance category, override intent to maintenance_report
  if (bestCategory !== "none" && bestIntent === "general") {
    bestIntent = "maintenance_report";
  }

  // Detect urgency
  let urgency: "low" | "medium" | "high" | "critical" = "medium";
  for (const [level, keywords] of Object.entries(URGENCY_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      urgency = level as "low" | "medium" | "high" | "critical";
      break; // Critical > high > low (checked in order)
    }
  }

  // Compute confidence
  const totalHits = bestIntentHits + bestCatHits;
  let confidence: "high" | "medium" | "low";
  if (totalHits >= 3) confidence = "high";
  else if (totalHits >= 1) confidence = "medium";
  else confidence = "low";

  return {
    intent: bestIntent,
    category: bestCategory,
    urgency,
    confidence,
    keywordHits: totalHits,
  };
}

/**
 * Determine if we should skip Claude API and use keyword results directly.
 * High confidence (2+ keyword hits) means deterministic is sufficient.
 */
export function shouldSkipClaude(result: KeywordMatchResult): boolean {
  return result.confidence === "high" && result.keywordHits >= 2;
}
