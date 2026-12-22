import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth, isAdmin } from "@/auth";
import { AdminTabs } from "@/components/AdminTabs";
import { ChatQuestions } from "@/components/ChatQuestions";
import { getChatLog } from "@/lib/chatLog";

export const metadata: Metadata = { title: "Chat questions" };
export const dynamic = "force-dynamic";

// What reps ask the Evidence Bot, with its answers. Admins only; not in the menu.
export default async function ChatQuestionsPage() {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) notFound();
  const entries = await getChatLog();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">Chat questions</h1>
      <AdminTabs current="/chat-questions" />
      <ChatQuestions entries={entries} />
    </div>
  );
}
