"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

function send(event: "page_view" | "pro_click", path: string) {
  const payload = JSON.stringify({
    event,
    path,
    referrer: typeof document === "undefined" ? "" : document.referrer,
  });
  const blob = new Blob([payload], { type: "application/json" });
  if (navigator.sendBeacon?.("/api/analytics", blob)) return;
  void fetch("/api/analytics", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
}

export function trackProClick() {
  if (typeof window === "undefined") return;
  send("pro_click", window.location.pathname === "/tracker" ? "/tracker" : "/");
}

export function AnalyticsBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/tracker") return;
    send("page_view", pathname);
  }, [pathname]);

  return null;
}
