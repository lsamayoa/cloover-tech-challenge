"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserLogger } from "@/infrastructure/logging/browser-logger";

export function AuthForm({ mode }: { mode: "register" | "login" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setFieldErrors({});
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(data)) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error?.message ?? "Please try again."); setFieldErrors(result.error?.fieldErrors ?? {}); return; }
      router.push(mode === "register" ? "/login?registered=1" : "/quotes/new"); router.refresh();
    } catch { setMessage("Connection failed. Please try again."); browserLogger.error("auth.request_failed", { code: "NETWORK_ERROR" }); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} noValidate>
    {message && <p className="notice error" role="alert">{message}</p>}
    <div className="form-grid">
      {mode === "register" && <div className="field wide"><label htmlFor="fullName">Full name</label><input id="fullName" name="fullName" autoComplete="name" required aria-invalid={!!fieldErrors.fullName} aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined} />{fieldErrors.fullName && <small id="fullName-error">{fieldErrors.fullName}</small>}</div>}
      <div className="field wide"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "email-error" : undefined} />{fieldErrors.email && <small id="email-error">{fieldErrors.email}</small>}</div>
      <div className="field wide"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={mode === "register" ? 12 : undefined} aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? "password-error" : undefined} />{fieldErrors.password && <small id="password-error">{fieldErrors.password}</small>}</div>
    </div>
    <button className="button" disabled={busy} type="submit">{busy ? "Working…" : mode === "register" ? "Create account" : "Sign in"}</button>
  </form>;
}
