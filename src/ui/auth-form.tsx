"use client";

import { useActionState } from "react";
import { loginAction, registerAction } from "@/server/actions";
import type { FormState } from "@/server/with-action";

type FieldProps = {
  name: string;
  label: string;
  state: FormState;
} & React.InputHTMLAttributes<HTMLInputElement>;

function Field({ name, label, state, ...input }: FieldProps) {
  const error = state.fieldErrors?.[name];
  return (
    <div className="field wide">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        defaultValue={state.values?.[name]}
        aria-invalid={!!error}
        aria-describedby={error ? `${name}-error` : undefined}
        {...input}
      />
      {error && <small id={`${name}-error`}>{error}</small>}
    </div>
  );
}

/** Works before JavaScript loads: the form posts to a Server Action, which sets the session and redirects. */
export function AuthForm({ mode }: { mode: "register" | "login" }) {
  const [state, formAction, pending] = useActionState(mode === "register" ? registerAction : loginAction, {});
  const registering = mode === "register";
  return (
    <form action={formAction} noValidate>
      {state.message && <p className="notice error" role="alert">{state.message}</p>}
      <div className="form-grid">
        {registering && <Field name="fullName" label="Full name" state={state} autoComplete="name" required />}
        <Field name="email" label="Email" state={state} type="email" autoComplete="email" required />
        <Field
          name="password"
          label="Password"
          state={state}
          type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? 12 : undefined}
          required
        />
      </div>
      <button className="button" disabled={pending} type="submit">
        {pending ? "Working…" : registering ? "Create account" : "Sign in"}
      </button>
    </form>
  );
}
