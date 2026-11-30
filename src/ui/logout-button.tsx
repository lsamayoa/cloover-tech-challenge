"use client";

import { useRouter } from "next/navigation";
import { browserLogger } from "@/infrastructure/logging/browser-logger";

export function LogoutButton() {
  const router = useRouter();
  return <button className="nav-button" type="button" onClick={async () => {
    try { await fetch("/api/auth/logout", { method: "POST" }); router.push("/login"); router.refresh(); }
    catch { browserLogger.error("auth.logout_failed", { code: "NETWORK_ERROR" }); }
  }}>Sign out</button>;
}
