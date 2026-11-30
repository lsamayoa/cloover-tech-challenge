"use client";

import { useActionState, useState, type FormEvent } from "react";
import { z } from "zod";
import { quoteDomainService } from "@/domain/quote/service";
import { createQuoteAction } from "@/server/actions";
import type { FormState } from "@/server/with-action";
import { euro } from "./format";

type Draft = {
  fullName: string;
  email: string;
  address: string;
  monthlyConsumptionKwh: string;
  systemSizeKw: string;
  downPayment: string;
};

type FieldSpec = { name: keyof Draft; label: string; type?: "text" | "email" | "number"; wide?: boolean };

const fields: FieldSpec[] = [
  { name: "fullName", label: "Full name" },
  { name: "email", label: "Email", type: "email" },
  { name: "address", label: "Address", wide: true },
  { name: "monthlyConsumptionKwh", label: "Monthly consumption (kWh)", type: "number" },
  { name: "systemSizeKw", label: "System size (kW)", type: "number" },
  { name: "downPayment", label: "Down payment (EUR)", type: "number" },
];

const REVIEW_FIELDS = "Please review the highlighted fields.";

/** The draft as the Server Action will send it: empty numbers are missing, except the optional down payment. */
function requestBody(draft: Draft) {
  const number = (value: string, empty: number | null) => value.trim() === "" ? empty : Number(value);
  return {
    fullName: draft.fullName,
    email: draft.email,
    address: draft.address,
    monthlyConsumptionKwh: number(draft.monthlyConsumptionKwh, null),
    systemSizeKw: number(draft.systemSizeKw, null),
    downPayment: number(draft.downPayment, 0),
  };
}

function livePreview(draft: Draft) {
  try {
    return quoteDomainService.preview(requestBody(draft));
  } catch (error) {
    if (error instanceof z.ZodError) return null;
    throw error;
  }
}

/**
 * Posts to a Server Action, which stays authoritative and also works before JavaScript loads. In the browser the
 * same Zod schema checks each field when it loses focus and the whole form before it is sent.
 */
export function QuoteForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createQuoteAction, {});
  const [draft, setDraft] = useState<Draft>({ fullName, email, address: "", monthlyConsumptionKwh: "400", systemSizeKw: "6", downPayment: "0" });
  // Field errors belong to one submission; editing a field hides its error until the next one.
  const [edited, setEdited] = useState<{ state: FormState; names: Array<keyof Draft> }>({ state, names: [] });
  const editedNames = edited.state === state ? edited.names : [];
  // Fields the user has left or tried to submit; only those show browser-side errors.
  const [checked, setChecked] = useState<ReadonlySet<keyof Draft>>(new Set());
  const [blocked, setBlocked] = useState(false);
  const clientErrors = quoteDomainService.check(requestBody(draft));
  const serverError = (name: keyof Draft) => editedNames.includes(name) ? undefined : state.fieldErrors?.[name];
  const fieldError = (name: keyof Draft) => (checked.has(name) ? clientErrors[name] : undefined) ?? serverError(name);
  const hasErrors = fields.some(({ name }) => fieldError(name));
  const message = blocked && hasErrors ? REVIEW_FIELDS : state.message;
  const preview = livePreview(draft);

  function update(name: keyof Draft, value: string) {
    setDraft(current => ({ ...current, [name]: value }));
    setEdited({ state, names: [...editedNames, name] });
  }

  function check(name: keyof Draft) {
    setChecked(current => new Set(current).add(name));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    const invalid = fields.find(({ name }) => clientErrors[name]);
    setChecked(new Set(fields.map(({ name }) => name)));
    setBlocked(!!invalid);
    if (!invalid) return;
    event.preventDefault();
    event.currentTarget.querySelector<HTMLInputElement>(`#${invalid.name}`)?.focus();
  }

  return <>
    <section className="panel lead">
      <p className="eyebrow">Solar financing</p>
      <h1>New quote</h1>
      <p className="muted">Contact details are prefilled from your account. You can change them for this quote.</p>
      <form action={formAction} onSubmit={submit} noValidate>
        {message && <p className="notice error" role="alert">{message}</p>}
        <div className="form-grid">
          {fields.map(({ name, label, type = "text", wide = false }) => {
            const error = fieldError(name);
            return (
              <div className={`field ${wide ? "wide" : ""}`} key={name}>
                <label htmlFor={name}>{label}</label>
                <input
                  id={name}
                  name={name}
                  type={type}
                  value={draft[name]}
                  onChange={event => update(name, event.target.value)}
                  onBlur={() => check(name)}
                  required={name !== "downPayment"}
                  step={type === "number" ? name === "monthlyConsumptionKwh" ? "1" : ".01" : undefined}
                  aria-invalid={!!error}
                  aria-describedby={error ? `${name}-error` : undefined}
                />
                {error && <small id={`${name}-error`}>{error}</small>}
              </div>
            );
          })}
        </div>
        <button className="button" disabled={pending} type="submit">{pending ? "Calculating…" : "Get pre-qualification"}</button>
      </form>
    </section>
    <aside className="preview live-preview" aria-label="Live system estimate">
      <p className="eyebrow">Live estimate</p>
      <h2>Preview your system</h2>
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
