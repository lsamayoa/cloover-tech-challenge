import Link from "next/link";
import { SiteHeader } from "@/ui/site-header";

// Static like `forbidden.tsx`: reading the session here would opt every route out of prerendering.
export default function NotFound() {
  return <><SiteHeader /><main className="page review"><h1>Page not found</h1><p className="muted">The page or quote you are looking for does not exist, or it belongs to another account.</p><Link href="/">Back to GreenQuote</Link></main></>;
}
