import Link from "next/link";
import { AuthForm } from "@/ui/auth-form";
import { SiteHeader } from "@/ui/site-header";

export default function RegisterPage() {
  return <><SiteHeader current="register" /><main className="page split"><section className="panel lead"><p className="eyebrow">Account access</p><h1>Register</h1><p className="muted">Create an account to save and review your quotes.</p><AuthForm mode="register" /><p className="below-form">Already have an account? <Link href="/login">Sign in</Link></p></section><aside className="preview"><p className="eyebrow">Why create an account?</p><h2>Keep every quote in one place.</h2><p>Sign in to revisit saved prices, offers, and contact details.</p></aside></main></>;
}
