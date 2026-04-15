/**
 * SCRIBE Claude API Analyzer — fallback for ambiguous text (Step 2).
 * Uses Claude API to extract structured intent, sentiment, category, and action items.
 */

import { log } from "../_shared/logger.ts";

export interface ClaudeAnalysis {
  intent: string;
  sentiment: "positive" | "neutral" | "negative";
  category: string;
  villa_mentioned: string | null;
  urgency: "low" | "medium" | "high" | "critical";
  staff_mentioned: string[];
  action_items: string[];
  summary_en: string;
}

const DEFAULT_ANALYSIS: ClaudeAnalysis = {
  intent: "general",
  sentiment: "neutral",
  category: "none",
  villa_mentioned: null,
  urgency: "medium",
  staff_mentioned: [],
  action_items: [],
  summary_en: "",
};

/**
 * Analyze text using Claude API for structured extraction.
 */
export async function analyzeWithClaude(text: string): Promise<ClaudeAnalysis> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) {
    log.warn("SCRIBE", "ANTHROPIC_API_KEY not set, returning defaults");
    return { ...DEFAULT_ANALYSIS, summary_en: text.substring(0, 100) };
  }

  const prompt = `Analyze this message from an Ekostay villa staff member.
The message may be in Hindi, English, or Hinglish (mixed Hindi-English).

Message: "${text}"

Extract the following in JSON format:
{
  "intent": "maintenance_report | attendance_query | leave_request | supply_request | general | complaint | appreciation",
  "sentiment": "positive | neutral | negative",
  "category": "electrical | plumbing | pool | ac | paint | garden | pest | furniture | cleaning | appliances | linen | structural | other | none",
  "villa_mentioned": "villa name if detected, else null",
  "urgency": "low | medium | high | critical",
  "staff_mentioned": ["names if any"],
  "action_items": ["list of concrete actions needed"],
  "summary_en": "one-line English summary of the message"
}

Respond ONLY with valid JSON. No explanation.`;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 500,
        temperature: 0,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      log.error("SCRIBE", `Claude API error: ${res.status}`, { error: errText });
      return { ...DEFAULT_ANALYSIS, summary_en: text.substring(0, 100) };
    }

    const data = await res.json();
    const responseText = data.content?.[0]?.text ?? "";

    // Parse JSON from response (handle markdown code blocks)
    const jsonStr = responseText.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(jsonStr) as ClaudeAnalysis;

    // Validate and normalize
    return {
      intent: parsed.intent || "general",
      sentiment: parsed.sentiment || "neutral",
      category: parsed.category || "none",
      villa_mentioned: parsed.villa_mentioned || null,
      urgency: parsed.urgency || "medium",
      staff_mentioned: Array.isArray(parsed.staff_mentioned) ? parsed.staff_mentioned : [],
      action_items: Array.isArray(parsed.action_items) ? parsed.action_items : [],
      summary_en: parsed.summary_en || text.substring(0, 100),
    };
  } catch (error) {
    log.error("SCRIBE", error, { action: "claude_analyze" });
    return { ...DEFAULT_ANALYSIS, summary_en: text.substring(0, 100) };
  }
}

/**
 * Draft a professional response to a guest review using Claude.
 */
export async function draftReviewResponse(
  reviewText: string,
  sentiment: string,
  villaName: string,
): Promise<string> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return "";

  const prompt = `Draft a professional, empathetic response to this guest review for an OTA platform (Airbnb/Booking.com).
The review is for a villa called "${villaName}".
Sentiment: ${sentiment}

Guest review: "${reviewText}"

Requirements:
- Keep under 100 words
- Be warm and professional
- If negative, acknowledge the issue and mention steps being taken
- If positive, thank them and invite them back
- Sign off as "Team Ekostay"

Respond with ONLY the review response text. No explanation.`;

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 300,
        temperature: 0.3,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) return "";

    const data = await res.json();
    return data.content?.[0]?.text?.trim() ?? "";
  } catch {
    return "";
  }
}
