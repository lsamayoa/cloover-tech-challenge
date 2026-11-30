"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserLogger } from "@/infrastructure/logging/browser-logger";

export function QuoteForm({ fullName, email }: { fullName: string; email: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setFieldErrors({});
    const data = new FormData(event.currentTarget);
    const requiredNumber = (name: string) => data.get(name) === "" ? null : Number(data.get(name));
    const body = {
      fullName: data.get("fullName"), email: data.get("email"), address: data.get("address"),
      monthlyConsumptionKwh: requiredNumber("monthlyConsumptionKwh"),
      systemSizeKw: requiredNumber("systemSizeKw"), downPayment: Number(data.get("downPayment") || 0),
    };
    try {
      const response = await fetch("/api/quotes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error?.message ?? "Please try again."); setFieldErrors(result.error?.fieldErrors ?? {}); return; }
      router.push(`/quotes/${result.quote.id}`); router.refresh();
    } catch { setMessage("Connection failed. Please try again."); browserLogger.error("quote.request_failed", { code: "NETWORK_ERROR" }); }
    finally { setBusy(false); }
  }
  const field = (name: string, label: string, value: string, type = "text", wide = false) => <div className={`field ${wide ? "wide" : ""}`}><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} defaultValue={value} required={name !== "downPayment"} step={type === "number" ? name === "monthlyConsumptionKwh" ? "1" : ".01" : undefined} aria-invalid={!!fieldErrors[name]} aria-describedby={fieldErrors[name] ? `${name}-error` : undefined} />{fieldErrors[name] && <small id={`${name}-error`}>{fieldErrors[name]}</small>}</div>;
  return <form onSubmit={submit} noValidate>
    {message && <p className="notice error" role="alert">{message}</p>}
    <div className="form-grid">
      {field("fullName", "Full name", fullName)}{field("email", "Email", email, "email")}{field("address", "Address", "", "text", true)}
      {field("monthlyConsumptionKwh", "Monthly consumption (kWh)", "400", "number")}{field("systemSizeKw", "System size (kW)", "6", "number")}{field("downPayment", "Down payment (EUR)", "0", "number")}
    </div>
    <button className="button" disabled={busy} type="submit">{busy ? "Calculating…" : "Get pre-qualification"}</button>
  </form>;
}
