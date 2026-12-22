"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** Reports page changes made by clicking inside the Hub. The first page of a
 * visit is recorded by the server itself (see `authorized` in auth.ts). */
export function VisitBeacon() {
  const pathname = usePathname();
  const last = useRef(pathname);

  useEffect(() => {
    if (last.current === pathname) return;
    const cameFromSignIn = last.current.startsWith("/signin");
    last.current = pathname;
    if (cameFromSignIn || pathname.startsWith("/signin")) return;
    fetch("/api/visit", { method: "POST", body: pathname, keepalive: true }).catch(() => {});
  }, [pathname]);

  return null;
}
