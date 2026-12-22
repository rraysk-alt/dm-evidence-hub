import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth, isAdmin } from "@/auth";
import { AdminTabs } from "@/components/AdminTabs";
import { VisitorsDashboard } from "@/components/VisitorsDashboard";
import { getChatLog } from "@/lib/chatLog";
import { getObjections } from "@/lib/content";
import { getVisits } from "@/lib/visits";

export const metadata: Metadata = { title: "Visitors" };
export const dynamic = "force-dynamic";

// Who opens the Hub, and what they open. Admins only; not in the menu.
export default async function VisitorsPage() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !isAdmin(email)) notFound();
  const [visits, questionDates] = await Promise.all([
    getVisits(),
    getChatLog().then(
      (log) => log.flatMap((e) => (e.askedAt ? [e.askedAt] : [])),
      (e) => {
        console.error("Chat log unavailable:", e);
        return null;
      },
    ),
  ]);
  const pageTitles: Record<string, string> = { "/": "Home", "/ecosystem": "Evidence Ecosystem" };
  for (const o of getObjections()) pageTitles[`/objection/${o.id}`] = o.title;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">Visitors</h1>
      <AdminTabs current="/visitors" />
      <VisitorsDashboard
        visits={visits}
        questionDates={questionDates}
        pageTitles={pageTitles}
        myEmail={email.toLowerCase()}
        now={Date.now()}
      />
    </div>
  );
}
