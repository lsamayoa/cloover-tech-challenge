import Link from "next/link";
import type { UserAccount } from "@/domain/auth/model";
import { LogoutButton } from "./logout-button";
import { type NavLink, SiteNav } from "./site-nav";

const signedOutLinks: NavLink[] = [{ href: "/register", label: "Register" }, { href: "/login", label: "Login" }];

function signedInLinks(user: UserAccount): NavLink[] {
  return [
    { href: "/quotes/new", label: "New quote" },
    { href: "/quotes", label: "My quotes" },
    ...(user.role === "admin" ? [{ href: "/admin/quotes", label: "Admin quotes" }] : []),
  ];
}

/** Rendered by the route-group layouts, so it stays mounted across navigation; the current link follows the URL. */
export function SiteHeader({ user }: { user?: UserAccount }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="brand" href={user ? "/quotes/new" : "/login"}>GreenQuote</Link>
        <SiteNav links={user ? signedInLinks(user) : signedOutLinks}>{user && <LogoutButton />}</SiteNav>
      </div>
    </header>
  );
}
