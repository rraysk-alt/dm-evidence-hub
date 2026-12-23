import { readFile } from "node:fs/promises";
import path from "node:path";

// The Evidence Ecosystem page: a self-contained HTML page (map + walkthrough)
// served as-is. It sits behind the same Google sign-in as the rest of the Hub
// (see middleware.ts), and is deliberately NOT in public/, which is ungated.
// Not linked from the Hub's menu: people reach it through a shared link.
// To update: replace content/pages/ecosystem.html and redeploy.
export const dynamic = "force-static";

// This page doesn't use the Hub layout, so it needs its own PostHog setup, with the
// same settings as PostHogProvider: logged-in page views are sent by the server.
function trackingScript(key: string): string {
  return `<script>
(function(){
  var ph = window.posthog = window.posthog || [];
  if (ph.__SV) return;
  ph._i = []; ph.__SV = 1;
  ph.init = function(key, config){
    var s = document.createElement("script");
    s.async = true; s.src = "/ingest/static/array.js";
    document.head.appendChild(s);
    ph._i.push([key, config, "posthog"]);
  };
  ph.people = ph.people || [];
  ph.init(${JSON.stringify(key)}, {
    api_host: "/ingest", ui_host: "https://eu.posthog.com",
    person_profiles: "identified_only", capture_pageview: false, capture_pageleave: true,
    loaded: function(client){
      fetch("/api/auth/session").then(function(r){ return r.json(); }).catch(function(){ return null; }).then(function(session){
        var u = session && session.user;
        if (u && u.email) client.identify(u.email, { email: u.email, name: u.name || undefined });
        else client.capture("$pageview", { $current_url: location.href });
      });
    }
  });
})();
</script>`;
}

export async function GET() {
  const html = await readFile(
    path.join(process.cwd(), "content/pages/ecosystem.html"),
    "utf8",
  );
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  // Function replacement: a plain string would treat "$p" etc. as a pattern.
  const page = key ? html.replace("</body>", () => `${trackingScript(key)}\n</body>`) : html;
  return new Response(page, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
