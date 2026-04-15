/**
 * EKOS Internationalization Layer.
 * All WhatsApp-facing messages in Hindi (hi) and English (en).
 * Caretakers default to Hindi; managers/founders default to English.
 */

export type Lang = "hi" | "en";

export type MessageKey =
  // Attendance
  | "attendance_confirmed"
  | "attendance_late"
  | "attendance_absent"
  | "attendance_window_closed"
  | "attendance_before_window"
  | "attendance_already_marked"
  | "attendance_location_mismatch"
  | "attendance_location_required"
  | "attendance_checkout"
  | "attendance_reminder"
  // Tickets
  | "ticket_created"
  | "ticket_assigned"
  | "ticket_resolved"
  | "ticket_escalated"
  | "ticket_approved"
  | "ticket_rejected"
  // SLA
  | "sla_breach_alert"
  // SOP
  | "sop_reminder"
  | "sop_violation_warning"
  | "sop_violation_fine"
  // Penalty
  | "penalty_created"
  | "penalty_approved"
  | "penalty_rejected"
  // Briefing
  | "daily_briefing_greeting"
  | "daily_briefing_all_clear"
  | "daily_briefing_footer"
  // Pre-checkin
  | "precheckin_checklist"
  | "precheckin_item_done"
  | "precheckin_all_done"
  | "precheckin_escalation"
  // Coach
  | "coach_high_performer"
  | "coach_average_performer"
  | "coach_low_performer"
  | "coach_top_recognition"
  // Owner
  | "owner_report_header"
  | "owner_welcome"
  // General
  | "voice_processing"
  | "voice_transcription_failed"
  | "unknown_registration"
  | "help_menu_prompt"
  | "error_generic";

const messages: Record<Lang, Record<MessageKey, string>> = {
  hi: {
    // Attendance
    attendance_confirmed: "✅ Attendance darj ho gayi!\n📍 {villa_name}\n⏰ {time}",
    attendance_late: "⚠️ Aap late hain!\n{villa_name} par {delay} ki deri.\nJurmana: ₹{fine_amount}",
    attendance_absent: "Aapki attendance absent darj hui hai. Jurmana: ₹{fine_amount}.\nGalti hone par apne manager se baat karein.",
    attendance_window_closed: "Attendance window band ho chuki hai (10 AM). Aap absent darj kiye gaye hain.",
    attendance_before_window: "Attendance window subah 6 baje khulta hai. Baad mein try karein.",
    attendance_already_marked: "Aaj ki attendance pehle se darj hai. Accha din ho!",
    attendance_location_mismatch: "⚠️ Location mismatch: Aap {distance}m door hain apne assigned villa se.\nManager ko suchit kiya gaya hai.",
    attendance_location_required: "📍 Selfie mili! Apni live location share karein attendance verify karne ke liye.",
    attendance_checkout: "Check-out darj ho gaya. Shubh sandhya!",
    attendance_reminder: "Yaad dilana: Apni selfie + location bhejkar attendance lagayein. Window 10 AM tak hai.",
    // Tickets
    ticket_created: "🔧 Ticket ban gaya!\n#{ticket_id}: {description}\nPriority: {priority}",
    ticket_assigned: "🔧 Ticket #{ticket_id} aapko assign hua hai.\nVilla: {villa_name}\nCategory: {category}\nPriority: {priority}\n\n{description}",
    ticket_resolved: "✅ Ticket #{ticket_id} solve ho gaya!",
    ticket_escalated: "🚨 Ticket #{ticket_id} escalate hua hai — {hours} ghante overdue.",
    ticket_approved: "Ticket #{ticket_id} approved ho gaya. Kaam jaldi shuru hoga.",
    ticket_rejected: "Ticket #{ticket_id} reject ho gaya. Details ke liye manager se baat karein.",
    // SLA
    sla_breach_alert: "🚨 SLA Breach [L{level}]\nTicket #{ticket_id} {overdue_time} overdue hai.\nPriority: {priority}\n{description}",
    // SOP
    sop_reminder: "📋 Aaj ke SOP pending hain. Pura karein.",
    sop_violation_warning: "⚠️ SOP Warning: {villa_name}\nCompletion: {pct}%\nRoz sabhi tasks complete karein.",
    sop_violation_fine: "SOP Jurmana: ₹{amount} — {villa_name}\nCompletion: {pct}%\n{missing_count} tasks adhure.",
    // Penalty
    penalty_created: "Jurmana: ₹{amount}\nKaran: {reason}",
    penalty_approved: "₹{amount} ka jurmana confirm ho gaya.\nKaran: {reason}",
    penalty_rejected: "₹{amount} ka jurmana cancel ho gaya.",
    // Briefing
    daily_briefing_greeting: "Suprabhat {name}! 🌅",
    daily_briefing_all_clear: "Aaj sab theek hai! Koi pending kaam nahi hai.",
    daily_briefing_footer: "Koi issue ho toh voice note bhejo! 🎙️",
    // Pre-checkin
    precheckin_checklist: "🏠 Pre-checkin: {villa_name}\n\nGuest: {guest_name} ({guest_count} log)\nCheck-in: {checkin_time}\n\n📋 Tayyari checklist:\n{items}\n\nSab photos bhejein!",
    precheckin_item_done: '✅ "{item}" — Ho gaya! ({done}/{total})\n\nBaaki {remaining} items.\nAgla: {next_item}\n\nPhoto bhejein!',
    precheckin_all_done: '✅ "{item}" — Ho gaya!\n\nSabhi {total} items complete! Villa tayyar hai. Bahut accha kaam!',
    precheckin_escalation: "⚠️ {villa_name} ki pre-checkin tayyari {pct}% complete hai. Guest {hours} ghante mein aa rahe hain.",
    // Coach
    coach_high_performer: "🌟 {name}, is hafte ka kaam bahut accha raha!\nScore: {score}/100 | Rank: #{rank}/{total}\nAise hi karte raho! 💪",
    coach_average_performer: "👍 {name}, accha kaam is hafte!\nScore: {score}/100 | Rank: #{rank}/{total}\nThoda aur mehnat se top 3 mein aa sakte ho!",
    coach_low_performer: "🙏 {name}, is hafte thoda improve kar sakte ho.\nScore: {score}/100\nFocus: {focus_area}\nMadad chahiye toh bolo!",
    coach_top_recognition: "🏆 Badhai ho {name}!\nAap {city} mein #{rank} rank pe ho is hafte!\nAapki mehnat ko salaam! 🎉",
    // Owner
    owner_report_header: "📊 Monthly Report: {villa_name}",
    owner_welcome: "Namaste! Ekostay Owner Portal mein aapka swagat hai.",
    // General
    voice_processing: "🎙️ Voice note mili, process ho rahi hai...",
    voice_transcription_failed: "Maaf kijiye, voice note samajh nahi aayi. Dobara try karein ya type karein.",
    unknown_registration: "EKOS mein aapka phone number registered nahi hai.\n\nAgar aap Ekostay staff hain toh apne manager se contact karein.\n\nAgar aap homeowner hain toh Ekostay office se baat karein.",
    help_menu_prompt: "Aap kya karna chahte hain?",
    error_generic: "Maaf kijiye, kuch gadbad ho gayi. Baad mein try karein.",
  },
  en: {
    // Attendance
    attendance_confirmed: "✅ Attendance recorded!\n📍 {villa_name}\n⏰ {time}",
    attendance_late: "⚠️ Late check-in!\n{delay} late at {villa_name}.\nFine: ₹{fine_amount}",
    attendance_absent: "You have been marked absent. Fine: ₹{fine_amount}.\nContact your manager if this is an error.",
    attendance_window_closed: "Attendance window has closed (10 AM). You have been marked absent.",
    attendance_before_window: "Attendance window opens at 6 AM. Please try again later.",
    attendance_already_marked: "Attendance already recorded for today. Have a good day!",
    attendance_location_mismatch: "⚠️ Location mismatch: You are {distance}m from the nearest assigned villa.\nManager has been notified.",
    attendance_location_required: "📍 Selfie received! Please share your live location to verify attendance.",
    attendance_checkout: "Check-out recorded. Good evening!",
    attendance_reminder: "Reminder: Please mark attendance by sending a selfie with your location. Window closes at 10 AM.",
    // Tickets
    ticket_created: "🔧 Ticket created!\n#{ticket_id}: {description}\nPriority: {priority}",
    ticket_assigned: "🔧 Ticket #{ticket_id} assigned to you.\nVilla: {villa_name}\nCategory: {category}\nPriority: {priority}\n\n{description}",
    ticket_resolved: "✅ Ticket #{ticket_id} has been resolved!",
    ticket_escalated: "🚨 Ticket #{ticket_id} has been escalated — {hours} hours overdue.",
    ticket_approved: "Ticket #{ticket_id} has been approved. Work will begin soon.",
    ticket_rejected: "Ticket #{ticket_id} was not approved. Contact your manager for details.",
    // SLA
    sla_breach_alert: "🚨 SLA Breach [L{level}]\nTicket #{ticket_id} is {overdue_time} overdue.\nPriority: {priority}\n{description}",
    // SOP
    sop_reminder: "📋 Today's SOP checklist is pending. Please complete all tasks.",
    sop_violation_warning: "⚠️ SOP Warning: {villa_name}\nCompletion: {pct}%\nPlease complete all tasks daily.",
    sop_violation_fine: "SOP Fine: ₹{amount} — {villa_name}\nCompletion: {pct}%\n{missing_count} tasks incomplete.",
    // Penalty
    penalty_created: "Penalty: ₹{amount}\nReason: {reason}",
    penalty_approved: "Penalty of ₹{amount} has been confirmed.\nReason: {reason}",
    penalty_rejected: "Penalty of ₹{amount} has been cancelled.",
    // Briefing
    daily_briefing_greeting: "Good morning {name}!",
    daily_briefing_all_clear: "All clear today! No pending tasks.",
    daily_briefing_footer: "Send a voice note to report any issues! 🎙️",
    // Pre-checkin
    precheckin_checklist: "🏠 Pre-checkin: {villa_name}\n\nGuest: {guest_name} ({guest_count} guests)\nCheck-in: {checkin_time}\n\n📋 Preparation checklist:\n{items}\n\nPlease send photos of each completed item!",
    precheckin_item_done: '✅ "{item}" — Done! ({done}/{total})\n\n{remaining} items left.\nNext: {next_item}\n\nSend a photo when ready!',
    precheckin_all_done: '✅ "{item}" — Done!\n\nAll {total} items completed! Villa is ready for the guest. Great work!',
    precheckin_escalation: "⚠️ Pre-checkin prep for {villa_name} is {pct}% complete. Guest arrives in {hours} hours.",
    // Coach
    coach_high_performer: "🌟 Great week {name}!\nScore: {score}/100 | Rank: #{rank}/{total}\nKeep up the excellent work! 💪",
    coach_average_performer: "👍 Good effort {name}!\nScore: {score}/100 | Rank: #{rank}/{total}\nA bit more effort and you can reach the top 3!",
    coach_low_performer: "🙏 {name}, let's work on improving this week.\nScore: {score}/100\nFocus: {focus_area}\nReach out if you need any help!",
    coach_top_recognition: "🏆 Congratulations {name}!\nYou are ranked #{rank} in {city} this week!\nYour hard work is recognized! 🎉",
    // Owner
    owner_report_header: "📊 Monthly Report: {villa_name}",
    owner_welcome: "Welcome to the Ekostay Owner Portal!",
    // General
    voice_processing: "🎙️ Voice note received, processing...",
    voice_transcription_failed: "Sorry, we couldn't transcribe your voice note. Please try again or type your message.",
    unknown_registration: "Welcome to EKOS! Your phone number is not registered in our system.\n\nIf you are an Ekostay staff member, please contact your manager to register your number.\n\nIf you are a homeowner, please reach out to the Ekostay office for setup.",
    help_menu_prompt: "What would you like to do?",
    error_generic: "Sorry, something went wrong. Please try again later.",
  },
};

/**
 * Get a localized message with variable interpolation.
 *
 * @param key - Message key
 * @param lang - Language code ('hi' or 'en')
 * @param vars - Variables to interpolate: {key} → value
 */
export function getMessage(
  key: MessageKey,
  lang: Lang,
  vars: Record<string, string | number> = {},
): string {
  let msg = messages[lang]?.[key] ?? messages.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    msg = msg.replaceAll(`{${k}}`, String(v));
  }
  return msg;
}

/**
 * Determine the preferred language for a staff member.
 * Falls back to Hindi for field roles, English for management.
 */
export function getDefaultLang(role: string, preferred?: string | null): Lang {
  if (preferred === "en" || preferred === "hi") return preferred;
  const fieldRoles = ["caretaker", "housekeeping", "maintenance_tech"];
  return fieldRoles.includes(role) ? "hi" : "en";
}

/**
 * All WhatsApp template names with their Hindi/English language codes.
 * Used when sending Meta-approved template messages via DoubleTick.
 */
export const WHATSAPP_TEMPLATES = {
  ekos_morning_attendance: {
    hi: { name: "ekos_morning_attendance_hi", language: "hi" },
    en: { name: "ekos_morning_attendance", language: "en" },
  },
  ekos_daily_briefing: {
    hi: { name: "ekos_daily_briefing_hi", language: "hi" },
    en: { name: "ekos_daily_briefing", language: "en" },
  },
  ekos_ticket_assigned: {
    hi: { name: "ekos_ticket_assigned_hi", language: "hi" },
    en: { name: "ekos_ticket_assigned", language: "en" },
  },
  ekos_sla_breach_alert: {
    hi: { name: "ekos_sla_breach_alert_hi", language: "hi" },
    en: { name: "ekos_sla_breach_alert", language: "en" },
  },
  ekos_sop_violation: {
    hi: { name: "ekos_sop_violation_hi", language: "hi" },
    en: { name: "ekos_sop_violation", language: "en" },
  },
  ekos_precheckin_checklist: {
    hi: { name: "ekos_precheckin_checklist_hi", language: "hi" },
    en: { name: "ekos_precheckin_checklist", language: "en" },
  },
  ekos_weekly_performance: {
    hi: { name: "ekos_weekly_performance_hi", language: "hi" },
    en: { name: "ekos_weekly_performance", language: "en" },
  },
  ekos_guest_feedback: {
    hi: { name: "ekos_guest_feedback_hi", language: "hi" },
    en: { name: "ekos_guest_feedback", language: "en" },
  },
  ekos_owner_report: {
    hi: { name: "ekos_owner_report_hi", language: "hi" },
    en: { name: "ekos_owner_report", language: "en" },
  },
  ekos_penalty_notice: {
    hi: { name: "ekos_penalty_notice_hi", language: "hi" },
    en: { name: "ekos_penalty_notice", language: "en" },
  },
} as const;
