import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type ChatEntry = {
  id: number;
  question: string;
  answer: string;
  /** ISO date, or null for questions logged before dates were recorded. */
  askedAt: string | null;
};

type Row = { id: number; question: string | null; answer: string | null; asked_at: string | null };

/** The chatbot's Q&A log (n8n data table), newest first. Server-side only. */
export async function getChatLog(): Promise<ChatEntry[]> {
  const url = process.env.CHAT_LOG_URL;
  const key = process.env.CHAT_LOG_KEY;
  let rows: Row[];
  if (url && key) {
    const res = await fetch(url, { headers: { "x-hub-key": key }, cache: "no-store" });
    if (!res.ok) throw new Error(`Chat log request failed: ${res.status}`);
    rows = await res.json();
  } else if (process.env.NODE_ENV === "development") {
    rows = JSON.parse(await readFile(path.join(process.cwd(), ".data/chat-log.json"), "utf8"));
  } else {
    throw new Error("CHAT_LOG_URL / CHAT_LOG_KEY are not set");
  }
  return rows
    .map((r) => ({ id: r.id, question: r.question ?? "", answer: r.answer ?? "", askedAt: r.asked_at }))
    .sort((a, b) => b.id - a.id);
}
