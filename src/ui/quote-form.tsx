"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { quoteDomainService } from "@/domain/quote/service";
import { browserLogger } from "@/infrastructure/logging/browser-logger";
import { euro } from "./format";

type Draft = {
  fullName: string;
  email: string;
  address: string;
  monthlyConsumptionKwh: string;
  systemSizeKw: string;
  downPayment: string;
};

export function QuoteForm({ fullName, email }: { fullName: string; email: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ fullName, email, address: "", monthlyConsumptionKwh: "400", systemSizeKw: "6", downPayment: "0" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const requiredNumber = (value: string) => value === "" ? null : Number(value);
  const numericInputs = {
    monthlyConsumptionKwh: requiredNumber(draft.monthlyConsumptionKwh),
    systemSizeKw: requiredNumber(draft.systemSizeKw),
    downPayment: draft.downPayment === "" ? 0 : Number(draft.downPayment),
  };
  let preview: ReturnType<typeof quoteDomainService.preview> | null = null;
  try {
    preview = quoteDomainService.preview(numericInputs);
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
  }

  function update(name: keyof Draft, value: string) {
    setDraft(current => ({ ...current, [name]: value }));
    setFieldErrors(current => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setFieldErrors({});
    const body = { fullName: draft.fullName, email: draft.email, address: draft.address, ...numericInputs };
    try {
      const response = await fetch("/api/quotes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error?.message ?? "Please try again."); setFieldErrors(result.error?.fieldErrors ?? {}); return; }
      router.push(`/quotes/${result.quote.id}`); router.refresh();
    } catch { setMessage("Connection failed. Please try again."); browserLogger.error("quote.request_failed", { code: "NETWORK_ERROR" }); }
    finally { setBusy(false); }
  }

  const field = (name: keyof Draft, label: string, type = "text", wide = false) => <div className={`field ${wide ? "wide" : ""}`} key={name}>
    <label htmlFor={name}>{label}</label>
    <input id={name} name={name} type={type} value={draft[name]} onChange={event => update(name, event.target.value)} required={name !== "downPayment"} step={type === "number" ? name === "monthlyConsumptionKwh" ? "1" : ".01" : undefined} aria-invalid={!!fieldErrors[name]} aria-describedby={fieldErrors[name] ? `${name}-error` : undefined} />
    {fieldErrors[name] && <small id={`${name}-error`}>{fieldErrors[name]}</small>}
  </div>;

  return <>
    <section className="panel lead">
      <p className="eyebrow">Solar financing</p><h1>New quote</h1>
      <p className="muted">Contact details are prefilled from your account. You can change them for this quote.</p>
      <form onSubmit={submit} noValidate>
        {message && <p className="notice error" role="alert">{message}</p>}
        <div className="form-grid">
          {field("fullName", "Full name")}{field("email", "Email", "email")}{field("address", "Address", "text", true)}
          {field("monthlyConsumptionKwh", "Monthly consumption (kWh)", "number")}{field("systemSizeKw", "System size (kW)", "number")}{field("downPayment", "Down payment (EUR)", "number")}
        </div>
        <button className="button" disabled={busy} type="submit">{busy ? "Calculating…" : "Get pre-qualification"}</button>
      </form>
    </section>
    <aside className="preview live-preview" aria-label="Live system estimate">
      <p className="eyebrow">Live estimate</p><h2>Preview your system</h2>
      {preview ? <>
        <output className="stat" aria-live="polite">{euro(preview.result.systemPriceCents)}</output>
        <dl className="preview-facts">
          <dt>Monthly consumption</dt><dd>{preview.inputs.monthlyConsumptionKwh} kWh</dd>
          <dt>System</dt><dd>{preview.inputs.systemSizeHundredthsKw / 100} kW</dd>
          <dt>Down payment</dt><dd>{euro(preview.inputs.downPaymentCents)}</dd>
          <dt>To finance</dt><dd>{euro(preview.result.principalCents)}</dd>
        </dl>
      </> : <p className="muted" role="status">Enter valid consumption, system size, and down payment to see an estimate.</p>}
      <p className="muted">Your final band and offers appear after submission.</p>
    </aside>
  </>;
}
