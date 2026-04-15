// Agent types

export type AgentName =
  | "SENTINEL"
  | "MAESTRO"
  | "SCRIBE"
  | "GUARDIAN"
  | "ORACLE"
  | "ATLAS"
  | "NEXUS"
  | "PULSE"
  | "COACH"
  | "BRIEF";

export interface AgentRun {
  id: string;
  agent_name: AgentName;
  started_at: string;
  completed_at: string | null;
  status: "running" | "success" | "error";
  records_processed: number;
  errors: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AgentConfig {
  name: AgentName;
  fullName: string;
  trigger: string;
  usesAI: boolean;
  schedule?: string;
}

export const AGENT_CONFIGS: AgentConfig[] = [
  { name: "SENTINEL", fullName: "SLA & Anomaly Monitor", trigger: "Every 15 min", usesAI: false, schedule: "*/15 * * * *" },
  { name: "MAESTRO", fullName: "Auto-Assignment Engine", trigger: "On ticket INSERT", usesAI: false },
  { name: "SCRIBE", fullName: "Language Intelligence", trigger: "On inbound message", usesAI: true },
  { name: "GUARDIAN", fullName: "Compliance Scanner", trigger: "Daily 11 PM IST", usesAI: false, schedule: "30 17 * * *" },
  { name: "ORACLE", fullName: "Predictive Intelligence", trigger: "Daily 6 AM IST", usesAI: true, schedule: "30 0 * * *" },
  { name: "ATLAS", fullName: "Villa Health Engine", trigger: "Daily 2 AM IST", usesAI: false, schedule: "30 20 * * *" },
  { name: "NEXUS", fullName: "Booking Sync", trigger: "Every 30 min", usesAI: false, schedule: "*/30 * * * *" },
  { name: "PULSE", fullName: "Dashboard Cache", trigger: "Every 5 min", usesAI: false, schedule: "*/5 * * * *" },
  { name: "COACH", fullName: "Staff Performance", trigger: "Monday 9 AM IST", usesAI: true, schedule: "30 3 * * 1" },
  { name: "BRIEF", fullName: "Daily Briefing", trigger: "Daily 6 AM IST", usesAI: false, schedule: "30 0 * * *" },
];
