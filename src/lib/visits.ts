// Who opens which page. Recorded on the server, so a rep's browser or network
// can't block it.
export type Visit = { email: string; name: string; path: string; at: string };

type NewVisit = Omit<Visit, "at">;

/** Record one page open, in the Hub's own log and in PostHog. Never throws: a
 * logging problem must not affect the page. */
export async function recordVisit(visit: NewVisit, headers: Headers): Promise<void> {
  if (!process.env.HUB_VISITS_URL) return; // production only: not set in local dev or previews
  await Promise.all([saveToLog(visit), sendToPostHog(visit, headers)]);
}

async function saveToLog(visit: NewVisit): Promise<void> {
  const url = process.env.HUB_VISITS_URL;
  const key = process.env.CHAT_LOG_KEY;
  if (!url || !key) return;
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

/** Logged-in page views reach PostHog from here, not from the browser, where they
 * often never arrived. PostHogProvider and the Ecosystem page therefore only send
 * page views for people who aren't logged in: sending both would count twice. */
async function sendToPostHog(visit: NewVisit, headers: Headers): Promise<void> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key) return;
  const host = headers.get("host") ?? "";
  const ip = headers.get("x-forwarded-for")?.split(",")[0].trim();
  // The same uuid and time on a retry, so PostHog keeps only one copy.
  const body = JSON.stringify({
    api_key: key,
    event: "$pageview",
    distinct_id: visit.email, // same id as identify() in the browser
    uuid: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    properties: {
      $current_url: `https://${host}${visit.path}`,
      $host: host,
      $pathname: visit.path,
      $lib: "hub-server",
      // The visitor's address gives the country. Without it PostHog would use our server's.
      ...(ip ? { $ip: ip } : { $geoip_disable: true }),
      $set: { email: visit.email, ...(visit.name ? { name: visit.name } : {}) },
    },
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(process.env.POSTHOG_CAPTURE_URL ?? "https://eu.i.posthog.com/i/v0/e/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return;
      console.error(`Visit not sent to PostHog: ${res.status}`);
    } catch (e) {
      console.error("Visit not sent to PostHog:", e);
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
