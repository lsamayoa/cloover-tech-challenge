"use client";

import { useLinkStatus } from "next/link";

/**
 * Fixed-size hint inside a `<Link>` that shows while its navigation is pending. Signed-in pages use this rather
 * than `loading.tsx`: a route fallback starts streaming, which fixes the status at 200 before `notFound()` or
 * `forbidden()` can return a 404 or 403.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`link-hint ${pending ? "is-pending" : ""}`} />;
}
