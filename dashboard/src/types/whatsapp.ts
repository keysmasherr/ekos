// DoubleTick API types

export interface DoubleTickMessage {
  from: string;
  to: string;
  content: DoubleTickContent;
}

export type DoubleTickContent =
  | { text: string }
  | { language: string; templateName: string; templateData: TemplateData }
  | InteractiveContent;

export interface TemplateData {
  body: { placeholders: string[] };
  header?: { type: "IMAGE" | "VIDEO" | "DOCUMENT"; mediaUrl: string };
}

export interface InteractiveContent {
  type: "button" | "list";
  header?: { type: "text"; text: string };
  body: { text: string };
  action:
    | { buttons: InteractiveButton[] }
    | { button: string; sections: ListSection[] };
}

export interface InteractiveButton {
  type: "reply";
  reply: { id: string; title: string };
}

export interface ListSection {
  title: string;
  rows: Array<{ id: string; title: string; description?: string }>;
}

// Inbound webhook payload
export interface InboundMessage {
  id: string;
  from: string;
  type: "text" | "image" | "audio" | "video" | "document" | "interactive" | "location";
  timestamp: string;
  content: Record<string, unknown>;
}

export interface MessageStatusUpdate {
  messageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: string;
}
