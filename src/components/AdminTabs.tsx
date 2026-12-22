import Link from "next/link";

const TABS = [
  { href: "/chat-questions", label: "Chat questions" },
  { href: "/visitors", label: "Visitors" },
];

export function AdminTabs({ current }: { current: string }) {
  return (
    <nav aria-label="Usage pages" className="mb-6 flex gap-6 border-b border-gray-200">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          prefetch={false}
          aria-current={t.href === current ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2 text-sm font-medium ${
            t.href === current
              ? "border-[#009BAD] text-[#007987]"
              : "border-transparent text-gray-600 hover:text-[#007987]"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
