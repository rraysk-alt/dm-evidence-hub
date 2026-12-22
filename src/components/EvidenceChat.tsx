"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSession } from "next-auth/react";
import { usePostHog } from "posthog-js/react";

const WEBHOOK_URL =
  "https://marketing-nam.app.n8n.cloud/webhook/d105c3ad-3488-438c-b405-b856c90ce80e/chat";

const WELCOME =
  "I'm the DM Evidence AI ChatBot — I can answer any question on DM's studies, in any language. Try me!";

const STARTERS = [
  "What studies do we have on chairtime reduction?",
  "What's the strongest evidence on AI accuracy?",
  "Which studies cover patient compliance?",
];

type FollowUp = { num: string; label: string };

type Msg = {
  role: "user" | "bot";
  text: string;
  followUps?: FollowUp[];
  followUpTitle?: string;
};

const OPTION_RE = /\*\*(\d)\*\*\s*(?:→|->|–|-)\s*([^\n]+)/g;

/** Split a bot answer into the main body and the trailing "What next?" options. */
export function parseBotMessage(raw: string): Msg {
  const parts = raw.split(/\n\s*---\s*\n/);
  if (parts.length > 1) {
    const tail = parts[parts.length - 1];
    const options: FollowUp[] = [];
    let m: RegExpExecArray | null;
    const re = new RegExp(OPTION_RE.source, "g");
    while ((m = re.exec(tail)) !== null) {
      options.push({ num: m[1], label: m[2].trim() });
    }
    if (options.length > 0) {
      const titleMatch = tail.match(/\*\*([^*\n]+)\*\*/);
      return {
        role: "bot",
        text: parts.slice(0, -1).join("\n\n---\n\n").trim(),
        followUps: options,
        followUpTitle: titleMatch ? titleMatch[1].replace(/Reply with a number:?/i, "").trim() : undefined,
      };
    }
  }
  return { role: "bot", text: raw };
}

function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  let id = sessionStorage.getItem("dm-evidence-chat-session");
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem("dm-evidence-chat-session", id);
  }
  return id;
}

/** Copy a DOM node as BOTH rich HTML and plain text, so it pastes as a real
 * formatted table / clickable links into Gmail/Word, or clean text into Slack. */
async function copyRich(node: HTMLElement): Promise<boolean> {
  const html = node.innerHTML;
  const text = node.innerText;
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
}

const IconCopy = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);
const IconCheck = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6L9 17l-5-5" />
  </svg>
);

function CopyButton({
  targetRef,
  variant = "icon",
  label = "Copy",
  className = "",
  onCopied,
}: {
  targetRef: React.RefObject<HTMLDivElement | null>;
  variant?: "icon" | "text";
  label?: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  async function handle() {
    const node = targetRef.current;
    if (!node) return;
    if (await copyRich(node)) {
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 1500);
    }
  }
  if (variant === "text") {
    return (
      <button
        type="button"
        onClick={handle}
        className={`inline-flex items-center gap-1 text-[11px] font-medium transition ${copied ? "text-[#009BAD]" : "text-gray-400 hover:text-[#009BAD]"} ${className}`}
      >
        {copied ? IconCheck : IconCopy}
        {copied ? "Copied" : label}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={handle}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
      className={`inline-flex items-center gap-1 rounded-md border bg-white/95 px-1.5 py-1 text-[10px] font-medium shadow-sm backdrop-blur transition ${copied ? "border-[#84CFE8] text-[#009BAD]" : "border-gray-200 text-gray-500 hover:border-[#84CFE8] hover:text-[#009BAD]"} ${className}`}
    >
      {copied ? IconCheck : IconCopy}
      {copied ? "Copied" : ""}
    </button>
  );
}

/** Wraps a markdown block (table / key-takeaway) with a hover copy button. */
function CopyableBlock({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className={`group/cp relative ${className}`}>
      <div ref={ref}>{children}</div>
      <CopyButton
        targetRef={ref}
        className="absolute right-1.5 top-1.5 z-10 opacity-0 transition group-hover/cp:opacity-100 focus:opacity-100"
      />
    </div>
  );
}

export const mdComponents = {
  a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      {...props}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-[#00808F] underline decoration-[#84CFE8] decoration-2 underline-offset-2 hover:text-[#009BAD] hover:decoration-[#009BAD] after:content-['_↗'] after:text-[0.85em] after:opacity-80"
    />
  ),
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h3
      {...props}
      className="mt-4 mb-2 border-b-2 border-[#C9E8F4] pb-1 text-[15px] font-semibold text-[#007987]"
    />
  ),
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => (
    <p {...props} className="my-2 leading-relaxed" />
  ),
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => (
    <ul {...props} className="my-2 list-disc pl-5 space-y-1" />
  ),
  ol: (props: React.HTMLAttributes<HTMLOListElement>) => (
    <ol {...props} className="my-2 list-decimal pl-5 space-y-1" />
  ),
  blockquote: (props: React.HTMLAttributes<HTMLQuoteElement>) => (
    <CopyableBlock className="my-3">
      <blockquote
        {...props}
        className="rounded-lg border-l-4 border-[#009BAD] bg-[#E6F5FA] px-4 py-3 pr-10 not-italic [&>p]:my-0"
      />
    </CopyableBlock>
  ),
  table: (props: React.TableHTMLAttributes<HTMLTableElement>) => (
    <CopyableBlock className="my-3">
      <div className="overflow-x-auto rounded-lg border border-[#C9E8F4]">
        <table {...props} className="w-full border-collapse text-[12.5px]" />
      </div>
    </CopyableBlock>
  ),
  th: (props: React.ThHTMLAttributes<HTMLTableCellElement>) => (
    <th
      {...props}
      className="border border-[#009BAD] bg-[#009BAD] px-3 py-2 text-left font-semibold text-white"
    />
  ),
  td: (props: React.TdHTMLAttributes<HTMLTableCellElement>) => (
    <td {...props} className="border border-[#C9E8F4] px-3 py-2 align-top" />
  ),
  hr: () => <hr className="my-4 border-t border-[#C9E8F4]" />,
};

function BotMessage({
  msg,
  busy,
  copyable,
  onFollowUp,
  onCopied,
}: {
  msg: Msg;
  busy: boolean;
  copyable: boolean;
  onFollowUp: (label: string) => void;
  onCopied: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="max-w-[95%] rounded-2xl rounded-bl-md border border-gray-200 bg-white px-4 py-3 text-[13.5px] text-[#333337] shadow-sm">
        <div ref={bodyRef}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
            {msg.text}
          </ReactMarkdown>
        </div>
        {copyable && (
          <div className="mt-2 flex justify-end border-t border-gray-100 pt-1.5">
            <CopyButton targetRef={bodyRef} variant="text" label="Copy answer" onCopied={onCopied} />
          </div>
        )}
      </div>
      {msg.followUps && msg.followUps.length > 0 && (
        <div className="flex flex-col items-start gap-1.5 pl-1">
          {msg.followUpTitle && (
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              {msg.followUpTitle}
            </span>
          )}
          {msg.followUps.map((f) => (
            <button
              key={f.num}
              onClick={() => onFollowUp(f.label)}
              disabled={busy}
              className="rounded-full border border-[#009BAD] bg-white px-3.5 py-1.5 text-left text-[12.5px] font-medium text-[#007987] transition hover:bg-[#009BAD] hover:text-white disabled:opacity-50"
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function EvidenceChat() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([{ role: "bot", text: WELCOME }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<(text: string) => void>(() => {});
  const { status } = useSession();
  const posthog = usePostHog();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Introduce the bot by auto-opening it once, on a rep's first authenticated visit.
  useEffect(() => {
    if (status !== "authenticated") return;
    if (typeof window === "undefined") return;
    if (localStorage.getItem("dm-evidence-chat-introduced")) return;
    localStorage.setItem("dm-evidence-chat-introduced", "1");
    setOpen(true);
  }, [status]);

  // Let the nav AskBar open the chat and submit a question.
  useEffect(() => {
    const handler = (e: Event) => {
      setOpen(true);
      const q = (e as CustomEvent<{ q?: string }>).detail?.q;
      if (q) sendRef.current(q);
    };
    window.addEventListener("dm-chat:ask", handler);
    return () => window.removeEventListener("dm-chat:ask", handler);
  }, []);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setMessages((m) => [...m, { role: "user", text: trimmed }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sendMessage",
          sessionId: getSessionId(),
          chatInput: trimmed,
        }),
      });
      const data = await res.json();
      const output: string =
        data.output ?? data.text ?? "Sorry, something went wrong. Please try again.";
      setMessages((m) => [...m, parseBotMessage(output)]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "bot", text: "Sorry, I couldn't reach the evidence library. Please try again." },
      ]);
    } finally {
      setBusy(false);
    }
  }
  sendRef.current = send;

  // Bot is for signed-in DM reps only — hide it on the sign-in screen / when logged out.
  if (status !== "authenticated") return null;

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close evidence chat" : "Open evidence chat"}
        className={
          open
            ? "fixed bottom-6 right-6 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-[#009BAD] text-white shadow-lg transition hover:bg-[#007987] hover:shadow-xl"
            : "fixed bottom-6 right-6 z-[60] flex items-center gap-2.5 rounded-full bg-[#009BAD] py-3.5 pl-5 pr-6 text-white shadow-lg transition hover:bg-[#007987] hover:shadow-xl"
        }
      >
        {open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
              <path d="M12 3C7.03 3 3 6.58 3 11c0 2.05.87 3.92 2.3 5.33-.18 1.18-.65 2.4-1.55 3.35-.18.19-.05.5.21.49 1.84-.07 3.43-.76 4.61-1.5 1.05.34 2.2.53 3.43.53 4.97 0 9-3.58 9-8s-4.03-8-9-8z" />
            </svg>
            <span className="text-[14px] font-semibold whitespace-nowrap">Ask the Evidence Bot</span>
          </>
        )}
      </button>

      {/* Panel: full-screen on mobile, floating card on desktop, expandable */}
      {open && (
        <div
          className={`fixed z-[70] flex flex-col overflow-hidden border border-gray-200 bg-white shadow-2xl inset-0 h-[100dvh] w-full rounded-none sm:inset-auto sm:bottom-24 sm:right-6 sm:rounded-2xl ${
            expanded
              ? "sm:h-[85vh] sm:max-h-[85vh] sm:w-[min(780px,calc(100vw-3rem))]"
              : "sm:h-[640px] sm:max-h-[75vh] sm:w-[420px] sm:max-w-[calc(100vw-2rem)]"
          }`}
        >
          {/* Header */}
          <div className="flex items-start justify-between border-b-[3px] border-[#009BAD] bg-white px-4 py-3">
            <div>
              <Image src="/logo.png" alt="DentalMonitoring" width={150} height={28} className="h-6 w-auto" />
              <p className="mt-1.5 text-[15px] font-bold text-[#009BAD]">
                The DM Evidence AI ChatBot
              </p>
              <p className="text-[12px] text-gray-500">
                Evidence-based answers from the evidence library
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setExpanded((x) => !x)}
                aria-label={expanded ? "Shrink chat" : "Expand chat"}
                title={expanded ? "Shrink" : "Expand"}
                className="hidden h-8 w-8 items-center justify-center rounded-full text-gray-400 transition hover:bg-[#E6F5FA] hover:text-[#009BAD] sm:flex"
              >
                {expanded ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 15H4v5M15 9h5V4M15 9l6-6M9 15l-6 6" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
                  </svg>
                )}
              </button>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition hover:bg-[#E6F5FA] hover:text-[#009BAD]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F7FBFD] px-4 py-4">
            {messages.map((msg, i) =>
              msg.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#009BAD] px-4 py-2.5 text-[13.5px] leading-relaxed text-white">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <BotMessage
                  key={i}
                  msg={msg}
                  busy={busy}
                  copyable={msg.text !== WELCOME}
                  onFollowUp={send}
                  onCopied={() => posthog?.capture("chat_answer_copied", { sessionId: getSessionId() })}
                />
              )
            )}
            {messages.length === 1 && !busy && (
              <div className="flex flex-col items-start gap-1.5 pl-1 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  Try asking
                </span>
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-[#009BAD] bg-white px-3.5 py-1.5 text-left text-[12.5px] font-medium text-[#007987] transition hover:bg-[#009BAD] hover:text-white"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {busy && (
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-gray-200 bg-white px-4 py-3 shadow-sm w-fit">
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#009BAD] [animation-delay:0ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#009BAD] [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#009BAD] [animation-delay:300ms]" />
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-center gap-2 border-t border-gray-200 bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about any DM study..."
              className="flex-1 rounded-full border border-gray-300 px-4 py-2.5 text-[16px] sm:text-[13.5px] outline-none transition focus:border-[#009BAD] focus:ring-2 focus:ring-[#C9E8F4]"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#009BAD] text-white transition hover:bg-[#007987] disabled:opacity-40"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </form>
        </div>
      )}
    </>
  );
}
