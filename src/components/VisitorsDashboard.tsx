"use client";

import { useMemo, useState } from "react";
import type { Visit } from "@/lib/visits";

const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [
  { id: "30", label: "Last 30 days", days: 30 },
  { id: "90", label: "Last 90 days", days: 90 },
  { id: "all", label: "All time", days: null },
] as const;
// The private usage pages say nothing about how reps use the Hub.
const PRIVATE_PAGES = new Set(["/visitors", "/chat-questions"]);

const parisDay = (iso: string | number) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

/** Monday of the week a YYYY-MM-DD day falls in. */
function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

type Bar = { key: string; label: string; sub?: string; value: number; detail: string };

function BarList({ bars, empty }: { bars: Bar[]; empty: string }) {
  if (bars.length === 0) return <p className="py-6 text-sm text-gray-500">{empty}</p>;
  const max = Math.max(...bars.map((b) => b.value));
  return (
    <ul>
      {bars.map((b) => (
        <li
          key={b.key}
          tabIndex={0}
          className="group relative grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[#009BAD] sm:grid-cols-[minmax(0,14rem)_1fr]"
        >
          <span className="min-w-0">
            <span className="block break-words text-sm text-gray-800">{b.label}</span>
            {b.sub && <span className="block text-xs text-gray-500">{b.sub}</span>}
          </span>
          <span className="flex items-center gap-2 border-l border-gray-300">
            {/* 2.5rem is kept free for the number, so the longest bar never pushes it out */}
            <span
              className="h-5 rounded-r bg-[#009BAD] group-hover:bg-[#00808F] group-focus-visible:bg-[#00808F]"
              style={{ width: `max(3px, calc((100% - 2.5rem) * ${b.value / max}))` }}
            />
            <span className="text-sm tabular-nums text-gray-800">{b.value}</span>
          </span>
          <Tip>{b.detail}</Tip>
        </li>
      ))}
    </ul>
  );
}

function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden w-max max-w-64 -translate-x-1/2 rounded-md bg-gray-900 px-2.5 py-1.5 text-xs text-white group-hover:block group-focus-visible:block">
      {children}
    </span>
  );
}

function WeekColumns({ weeks }: { weeks: { week: string; count: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  // Too many columns to date every one: date about six, always including the latest.
  const step = Math.ceil(weeks.length / 6);
  return (
    <ol className="flex">
      {weeks.map((w, i) => {
        const current = i === weeks.length - 1;
        return (
          <li key={w.week} tabIndex={0} className="group relative min-w-0 flex-1 outline-none">
            <div className="flex h-40 flex-col items-center justify-end border-b border-gray-300">
              <span className="text-xs tabular-nums text-gray-800">{w.count}</span>
              <span
                className="w-3/5 max-w-6 rounded-t bg-[#009BAD] group-hover:bg-[#00808F] group-focus-visible:bg-[#00808F]"
                style={{ height: `${(w.count / max) * 8.5}rem` }}
              />
            </div>
            <span className="block h-5 whitespace-nowrap pt-1 text-center text-xs text-gray-500">
              <span className={(weeks.length - 1 - i) % step === 0 ? "" : "sr-only"}>{shortDate(w.week)}</span>
            </span>
            <Tip>
              {w.count} {w.count === 1 ? "question" : "questions"}, week of {shortDate(w.week)}
              {current ? " (so far)" : ""}
            </Tip>
          </li>
        );
      })}
    </ol>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <p className="mb-3 text-xs text-gray-500">{note}</p>
      {children}
    </section>
  );
}

export function VisitorsDashboard({
  visits,
  questionDates,
  pageTitles,
  myEmail,
  now,
}: {
  visits: Visit[];
  /** null when the chat log couldn't be read. */
  questionDates: string[] | null;
  pageTitles: Record<string, string>;
  myEmail: string;
  now: number;
}) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["id"]>("30");
  const [includeMe, setIncludeMe] = useState(false);
  const days = PERIODS.find((p) => p.id === period)!.days;
  const since = days ? new Date(now - days * DAY).toISOString() : "";

  const { people, pages, opened } = useMemo(() => {
    const kept = visits.filter(
      (v) => v.at >= since && !PRIVATE_PAGES.has(v.path) && (includeMe || v.email !== myEmail),
    );
    const byPerson = new Map<string, { name: string; count: number; last: string; days: Set<string> }>();
    const byPage = new Map<string, { count: number; people: Set<string> }>();
    for (const v of kept) {
      const p = byPerson.get(v.email) ?? { name: "", count: 0, last: v.at, days: new Set<string>() };
      p.name = v.name || p.name;
      p.count += 1;
      if (v.at > p.last) p.last = v.at;
      p.days.add(parisDay(v.at));
      byPerson.set(v.email, p);
      const title = pageTitles[v.path];
      if (!title) continue; // mistyped or removed addresses
      const g = byPage.get(title) ?? { count: 0, people: new Set<string>() };
      g.count += 1;
      g.people.add(v.email);
      byPage.set(title, g);
    }
    const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
    return {
      opened: kept.length,
      people: [...byPerson].sort((a, b) => b[1].count - a[1].count || b[1].last.localeCompare(a[1].last)).map(
        ([email, p]): Bar => ({
          key: email,
          label: p.name || email,
          sub: `Last visit ${shortDate(p.last)}`,
          value: p.count,
          detail: `${n(p.count, "page", "pages")} opened on ${n(p.days.size, "day", "days")}`,
        }),
      ),
      pages: [...byPage].sort((a, b) => b[1].count - a[1].count).map(
        ([title, g]): Bar => ({
          key: title,
          label: title,
          value: g.count,
          detail: `Opened ${n(g.count, "time", "times")} by ${n(g.people.size, "person", "people")}`,
        }),
      ),
    };
  }, [visits, since, includeMe, myEmail, pageTitles]);

  const weeks = useMemo(() => {
    // Whole weeks: the first bar starts on its Monday, even if the period starts midweek.
    const from = days ? mondayOf(parisDay(now - days * DAY)) : "";
    const dates = (questionDates ?? []).map(parisDay).filter((d) => d >= from).sort();
    if (dates.length === 0) return [];
    const counts = new Map<string, number>();
    for (const d of dates) counts.set(mondayOf(d), (counts.get(mondayOf(d)) ?? 0) + 1);
    const out: { week: string; count: number }[] = [];
    const end = mondayOf(parisDay(now));
    for (let w = from || mondayOf(dates[0]); w <= end; ) {
      out.push({ week: w, count: counts.get(w) ?? 0 });
      const next = new Date(`${w}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 7);
      w = next.toISOString().slice(0, 10);
    }
    return out;
  }, [questionDates, days, now]);

  const noVisits = includeMe ? "No visits in this period." : "No visits by anyone else in this period.";
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-gray-700">
        <select
          aria-label="Period"
          value={period}
          onChange={(e) => setPeriod(e.target.value as typeof period)}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2"
        >
          {PERIODS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={includeMe} onChange={(e) => setIncludeMe(e.target.checked)} className="h-4 w-4 accent-[#009BAD]" />
          Include my visits
        </label>
      </div>

      <Section
        title="Pages opened by each person"
        note={`${people.length} ${people.length === 1 ? "person" : "people"}, ${opened} ${opened === 1 ? "page" : "pages"} opened. Recorded since 22 Dec 2026.`}
      >
        <BarList bars={people} empty={noVisits} />
      </Section>
      <Section title="Most opened pages" note="Number of times each page was opened. Recorded since 22 Dec 2026.">
        <BarList bars={pages} empty={noVisits} />
      </Section>
      <Section title="Chatbot questions per week" note="Everyone's questions, from the Hub and the separate chatbot link. Dates recorded since 20 Aug 2026.">
        {questionDates === null ? (
          <p className="py-6 text-sm text-gray-500">The chat log couldn&apos;t be loaded. Refresh the page to try again.</p>
        ) : weeks.length === 0 ? (
          <p className="py-6 text-sm text-gray-500">No questions in this period.</p>
        ) : (
          <WeekColumns weeks={weeks} />
        )}
      </Section>
    </>
  );
}
