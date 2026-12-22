import { after } from "next/server";
import { auth } from "@/auth";
import { recordVisit } from "@/lib/visits";

// Page changes inside the Hub (see VisitBeacon). Who it was comes from the
// session, never from the request.
export async function POST(req: Request) {
  const user = (await auth())?.user;
  if (!user?.email) return new Response(null, { status: 401 });
  const path = (await req.text()).slice(0, 300);
  if (!/^\/[\w\-/]*$/.test(path)) return new Response(null, { status: 400 });
  const visit = { email: user.email.toLowerCase(), name: user.name ?? "", path };
  after(() => recordVisit(visit));
  return new Response(null, { status: 204 });
}
