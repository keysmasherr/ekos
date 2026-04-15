/**
 * COACH Message Generator.
 * Uses Claude AI to generate personalized performance messages.
 */

import { sendText } from "../_shared/doubletick.ts";
import { log } from "../_shared/logger.ts";
import type { StaffPerformance } from "./performance-calculator.ts";

/**
 * Generate and send a personalized performance message for one staff member.
 */
export async function generateAndSendMessage(staff: StaffPerformance): Promise<boolean> {
  if (!staff.phone) return false;

  const message = await generateMessage(staff);
  if (!message) return false;

  const result = await sendText(staff.phone, message, "coach");
  return result.success;
}

/**
 * Generate a performance message using Claude AI.
 */
async function generateMessage(staff: StaffPerformance): Promise<string | null> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");

  // If no API key, generate a simple template-based message
  if (!apiKey) {
    return generateTemplateMessage(staff);
  }

  const language = staff.language === "hi" ? "Hindi (Devanagari script)" : "English";

  const prompt = `Generate a brief, warm, personalized WhatsApp performance message for a villa caretaker. Write in ${language}.

Staff: ${staff.name}
This week's performance:
- SOP compliance: ${staff.sopPct}%
- Attendance: ${staff.attendanceSummary}
- Tickets resolved: ${staff.ticketsResolved}/${staff.ticketsTotal}
- Guest mentions: ${staff.positivesMentions} positive, ${staff.negativeMentions} negative
- Fines: INR ${staff.fines}, Bonuses: INR ${staff.bonuses}
- Rank: #${staff.rank} of ${staff.totalInCity} in their city
- Overall score: ${staff.performanceScore}/100

Rules:
- If performance is good (score > 80): Celebrate specific achievements, mention rank
- If performance is average (60-80): Acknowledge effort, suggest 1 specific improvement
- If performance is low (< 60): Be supportive not punitive, identify the single biggest issue, offer help
- Keep under 150 words
- End with an encouraging line
- Do NOT use formal/corporate language - keep it friendly like a supportive manager
- Include 1-2 relevant emojis

Respond with ONLY the message text.`;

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
        max_tokens: 400,
        temperature: 0.5,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!res.ok) {
      log.warn("COACH", `Claude API error: ${res.status}`);
      return generateTemplateMessage(staff);
    }

    const data = await res.json();
    return data.content?.[0]?.text?.trim() ?? generateTemplateMessage(staff);
  } catch (error) {
    log.error("COACH", error, { action: "generate_message" });
    return generateTemplateMessage(staff);
  }
}

/**
 * Fallback template-based message when Claude API is unavailable.
 */
function generateTemplateMessage(staff: StaffPerformance): string {
  const isHindi = staff.language === "hi";

  if (staff.tier === "high") {
    return isHindi
      ? `${staff.name}, is hafte ka kaam bahut accha raha! 🌟\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nRank: #${staff.rank}/${staff.totalInCity}\nScore: ${staff.performanceScore}/100\n\nAise hi kaam karte raho! 💪`
      : `Great week ${staff.name}! 🌟\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nRank: #${staff.rank}/${staff.totalInCity}\nScore: ${staff.performanceScore}/100\n\nKeep up the excellent work! 💪`;
  }

  if (staff.tier === "low") {
    const biggestIssue = staff.absentDays > 1
      ? (isHindi ? "Attendance sudhaaro" : "Improve attendance")
      : staff.sopPct < 50
        ? (isHindi ? "SOP poora karo" : "Complete your SOPs")
        : (isHindi ? "Tickets jaldi solve karo" : "Resolve tickets faster");

    return isHindi
      ? `${staff.name}, is hafte thoda improve kar sakte ho.\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nScore: ${staff.performanceScore}/100\n\nFocus: ${biggestIssue}\n\nKoi madad chahiye toh bolo! 🙏`
      : `${staff.name}, let's work on improving this week.\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nScore: ${staff.performanceScore}/100\n\nFocus: ${biggestIssue}\n\nReach out if you need any help! 🙏`;
  }

  // Average
  return isHindi
    ? `${staff.name}, accha kaam is hafte! 👍\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nRank: #${staff.rank}/${staff.totalInCity}\nScore: ${staff.performanceScore}/100\n\nThoda aur mehnat se top 3 mein aa sakte ho!`
    : `Good effort ${staff.name}! 👍\n\nSOP: ${staff.sopPct}%\nAttendance: ${staff.attendanceSummary}\nRank: #${staff.rank}/${staff.totalInCity}\nScore: ${staff.performanceScore}/100\n\nA bit more effort and you can reach the top 3!`;
}

/**
 * Send special recognition to top 3 performers per city.
 */
export async function sendTopPerformerRecognition(
  topPerformers: Array<{ name: string; phone: string | null; rank: number; cityName: string | null; language: string }>,
): Promise<number> {
  let sent = 0;
  for (const p of topPerformers) {
    if (!p.phone) continue;

    const isHindi = p.language === "hi";
    const msg = isHindi
      ? `🏆 Badhai ho ${p.name}!\n\nAap ${p.cityName ?? "apne city"} mein #${p.rank} rank pe ho is hafte!\n\nAapki mehnat ko salaam! 🎉`
      : `🏆 Congratulations ${p.name}!\n\nYou are ranked #${p.rank} in ${p.cityName ?? "your city"} this week!\n\nYour hard work is recognized! 🎉`;

    const result = await sendText(p.phone, msg, "coach");
    if (result.success) sent++;
  }
  return sent;
}
