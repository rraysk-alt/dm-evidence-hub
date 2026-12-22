// The Hub's own record of who opens which page. It runs on the server, so unlike
// PostHog it can't be blocked by a rep's browser or network.
export type Visit = { email: string; name: string; path: string; at: string };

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

export async function getVisits(): Promise<Visit[]> {
  const url = process.env.HUB_VISITS_URL;
  const key = process.env.CHAT_LOG_KEY;
  if (!url || !key) throw new Error("HUB_VISITS_URL / CHAT_LOG_KEY are not set");
  const res = await fetch(url, { headers: { "x-hub-key": key }, cache: "no-store" });
  if (!res.ok) throw new Error(`Visit log request failed: ${res.status}`);
  return res.json();
}
