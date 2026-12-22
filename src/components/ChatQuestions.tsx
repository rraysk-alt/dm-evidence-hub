"use client";

import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatEntry } from "@/lib/chatLog";
import { mdComponents, parseBotMessage } from "@/components/EvidenceChat";

const PAGE_SIZE = 50;

function formatDate(iso: string | null): string {
  if (!iso) return "No date";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

function QuestionRow({ entry }: { entry: ChatEntry }) {
  const [open, setOpen] = useState(false);
  const panelId = `answer-${entry.id}`;
  return (
    <li className="border-b border-gray-100 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#F7FBFD]"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`mt-1 shrink-0 text-[#009BAD] transition-transform ${open ? "rotate-90" : ""}`}
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-gray-800">{entry.question}</span>
        <span className="shrink-0 pt-0.5 text-xs text-gray-500">{formatDate(entry.askedAt)}</span>
      </button>
      {open && (
        <div id={panelId} className="break-words bg-[#F7FBFD] py-3 pl-11 pr-4 text-sm text-[#333337]">
          {entry.answer ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
              {parseBotMessage(entry.answer).text}
            </ReactMarkdown>
          ) : (
            <p className="text-gray-500">No answer was saved for this question.</p>
          )}
        </div>
      )}
    </li>
  );
}

export function ChatQuestions({ entries }: { entries: ChatEntry[] }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.question.toLowerCase().includes(q) || e.answer.toLowerCase().includes(q));
  }, [entries, query]);

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setShown(PAGE_SIZE);
        }}
        placeholder="Search questions and answers"
        aria-label="Search questions and answers"
        className="mb-3 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-base outline-none focus:border-[#009BAD] focus:ring-2 focus:ring-[#C9E8F4] sm:text-sm"
      />
      <p className="mb-2 text-xs text-gray-500">
        {matches.length} {matches.length === 1 ? "question" : "questions"}
      </p>
      {matches.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          {matches.slice(0, shown).map((e) => (
            <QuestionRow key={e.id} entry={e} />
          ))}
        </ul>
      )}
      {matches.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE_SIZE)}
          className="mt-4 rounded-lg border border-[#009BAD] px-4 py-2 text-sm font-medium text-[#007987] hover:bg-[#E6F5FA]"
        >
          Show more
        </button>
      )}
    </>
  );
}
