import type { Metadata } from "next";
import Link from "next/link";
import { identityProvider } from "@/server/composition-root";
import { AuthForm } from "@/ui/auth-form";
import { KeycloakSignIn } from "@/ui/keycloak-sign-in";

export const metadata: Metadata = { title: "Login" };

/** Messages for the `error` codes that the Keycloak routes redirect with. Unknown codes show nothing. */
const keycloakErrors: Record<string, string> = {
  keycloak_cancelled: "Keycloak sign-in was cancelled.",
  keycloak_failed: "Keycloak sign-in failed. Try again.",
  keycloak_unavailable: "Keycloak sign-in is not available. Use your email and password.",
  account_exists: "An account with this email already exists; sign in with your password.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { registered, error } = await searchParams;
  const keycloakError = typeof error === "string" ? keycloakErrors[error] : undefined;
  return (
    <main className="page split">
      <section className="panel lead">
        <p className="eyebrow">Account access</p>
        <h1>Login</h1>
        {registered && <p className="notice" role="status">Account created. Sign in to continue.</p>}
        {keycloakError && <p className="notice error" role="alert">{keycloakError}</p>}
        <p className="muted">Welcome back. Sign in to continue.</p>
        {identityProvider() && <KeycloakSignIn />}
        <AuthForm mode="login" />
        <p className="below-form">New here? <Link href="/register">Create an account</Link></p>
      </section>
      <aside className="preview">
        <p className="eyebrow">Your account</p>
        <h2>Keep every quote in one place.</h2>
        <p>Revisit saved results and compare your financing options.</p>
      </aside>
    </main>
  );
}
