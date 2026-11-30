"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPending } from "./link-pending";

export type NavLink = { href: string; label: string };

/** A link is current on its own page, and "My quotes" also on a saved quote's detail page. */
function isCurrent(pathname: string, href: string) {
  if (pathname === href) return true;
  return href === "/quotes" && pathname.startsWith("/quotes/") && pathname !== "/quotes/new";
}

export function SiteNav({ links, children }: { links: NavLink[]; children?: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <nav className="site-nav" aria-label="Main navigation">
      {links.map(link => (
        <Link key={link.href} href={link.href} aria-current={isCurrent(pathname, link.href) ? "page" : undefined}>{link.label}<LinkPending /></Link>
      ))}
      {children}
    </nav>
  );
}
