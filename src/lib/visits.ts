// The Hub's own record of who opens which page. It runs on the server, so unlike
// PostHog it can't be blocked by a rep's browser or network.
export type Visit = { email: string; name: string; path: string; at: string };

export type Visitor = {
  email: string;
  name: string;
  pagesOpened: number;
  daysVisited: number;
  lastVisit: string;
};

const TIME_ZONE = "Europe/Paris";

/** Save one page open. Never throws: a logging problem must not affect the page. */
export async function recordVisit(visit: Omit<Visit, "at">): Promise<void> {
  const url = process.env.HUB_VISITS_URL;
  const key = process.env.CHAT_LOG_KEY;
  if (!url || !key) return; // not configured (local dev, previews)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-hub-key": key },
        body: JSON.stringify(visit),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return;
      console.error(`Visit not recorded: ${res.status}`);
    } catch (e) {
      console.error("Visit not recorded:", e);
      // A timed-out request may still have been saved; retrying could count it twice.
      if (e instanceof Error && e.name === "TimeoutError") return;
    }
  }
}

/** True when a person opens a page, as opposed to background data requests. */
export function isPageOpen(req: { method: string; headers: Headers }): boolean {
  return (
    req.method === "GET" &&
    (req.headers.get("accept") ?? "").includes("text/html") &&
    !/prefetch/i.test(req.headers.get("sec-purpose") ?? req.headers.get("purpose") ?? "")
  );
}

/** One row per person, most recent visitor first. */
export function summarize(visits: Visit[]): Visitor[] {
  const people = new Map<string, Visitor & { days: Set<string> }>();
  for (const v of [...visits].sort((a, b) => a.at.localeCompare(b.at))) {
    const p = people.get(v.email) ?? {
      email: v.email, name: "", pagesOpened: 0, daysVisited: 0, lastVisit: v.at, days: new Set<string>(),
    };
    p.name = v.name || p.name;
    p.pagesOpened += 1;
    p.lastVisit = v.at;
    p.days.add(new Date(v.at).toLocaleDateString("en-CA", { timeZone: TIME_ZONE }));
    people.set(v.email, p);
  }
  return [...people.values()]
    .map(({ days, ...p }) => ({ ...p, daysVisited: days.size }))
    .sort((a, b) => b.lastVisit.localeCompare(a.lastVisit));
}

export async function getVisitors(): Promise<Visitor[]> {
  const url = process.env.HUB_VISITS_URL;
  const key = process.env.CHAT_LOG_KEY;
  if (!url || !key) throw new Error("HUB_VISITS_URL / CHAT_LOG_KEY are not set");
  const res = await fetch(url, { headers: { "x-hub-key": key }, cache: "no-store" });
  if (!res.ok) throw new Error(`Visit log request failed: ${res.status}`);
  return summarize(await res.json());
}
