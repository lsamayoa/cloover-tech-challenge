import Link from "next/link";
import type { UserAccount } from "@/application/model";
import { LogoutButton } from "./logout-button";

export function SiteHeader({ user, current }: { user?: UserAccount; current?: string }) {
  const links = user
    ? [{ href: "/quotes/new", label: "New quote", key: "new" }, { href: "/quotes", label: "My quotes", key: "quotes" }, ...(user.role === "admin" ? [{ href: "/admin/quotes", label: "Admin quotes", key: "admin" }] : [])]
    : [{ href: "/register", label: "Register", key: "register" }, { href: "/login", label: "Login", key: "login" }];
  return <header className="site-header"><div className="site-header-inner"><Link className="brand" href={user ? "/quotes/new" : "/login"}>GreenQuote</Link><nav className="site-nav" aria-label="Main navigation">{links.map(link => <Link key={link.key} href={link.href} aria-current={current === link.key ? "page" : undefined}>{link.label}</Link>)}{user && <LogoutButton />}</nav></div></header>;
}
