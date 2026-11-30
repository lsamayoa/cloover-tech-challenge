"use client";

import { useActionState } from "react";
import { logoutAction } from "@/server/actions";

/** Ends the session through a Server Action; the user stays put and sees an error if that fails. */
export function LogoutButton() {
  const [state, formAction, pending] = useActionState(logoutAction, {});
  return (
    <form action={formAction} className="nav-form">
      <button className="nav-button" type="submit" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
      {state.message && <span className="nav-error" role="alert">Sign out failed. Try again.</span>}
    </form>
  );
}
