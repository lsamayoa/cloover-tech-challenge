import Link from "next/link";
import { SiteHeader } from "@/ui/site-header";

// Next.js ships this file with every route, so it stays static: reading the session here would make every page dynamic.
export default function Forbidden() {
  return <><SiteHeader /><main className="page review"><h1>Access denied</h1><p role="alert">You do not have access to this page.</p><Link href="/">Back to GreenQuote</Link></main></>;
}
