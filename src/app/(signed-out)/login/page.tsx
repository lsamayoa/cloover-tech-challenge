import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/ui/auth-form";

export const metadata: Metadata = { title: "Login" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { registered } = await searchParams;
  return (
    <main className="page split">
      <section className="panel lead">
        <p className="eyebrow">Account access</p>
        <h1>Login</h1>
        {registered && <p className="notice" role="status">Account created. Sign in to continue.</p>}
        <p className="muted">Welcome back. Sign in to continue.</p>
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
