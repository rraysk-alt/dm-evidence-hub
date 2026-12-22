import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth, isAdmin } from "@/auth";
import { AdminTabs } from "@/components/AdminTabs";
import { getVisitors } from "@/lib/visits";

export const metadata: Metadata = { title: "Visitors" };
export const dynamic = "force-dynamic";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
  });
}

// Everyone who opened the Hub while signed in. Admins only; not in the menu.
export default async function VisitorsPage() {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) notFound();
  const visitors = await getVisitors();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">Visitors</h1>
      <AdminTabs current="/visitors" />
      <p className="mb-2 text-xs text-gray-500">
        {visitors.length} {visitors.length === 1 ? "person" : "people"} since 22 Dec 2026. Times are Paris time.
      </p>
      {visitors.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 text-xs text-gray-500">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">Last visit</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Days visited</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Times opened</th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((v) => (
                <tr key={v.email} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-3">
                    <span className="block font-medium text-gray-800">{v.name || v.email}</span>
                    {v.name && <span className="block text-xs text-gray-500">{v.email}</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-gray-700">{formatDateTime(v.lastVisit)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{v.daysVisited}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700">{v.pagesOpened}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
