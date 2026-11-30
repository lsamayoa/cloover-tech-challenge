"use client";

import { useEffect } from "react";
import { browserLogger } from "@/infrastructure/logging/browser-logger";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // The digest matches the server log entry; the message itself is never shown, as it may hold internal details.
  useEffect(() => { browserLogger.error("page.render_failed", { code: error.digest ?? "UNKNOWN" }); }, [error]);
  return <main className="page review"><h1>Something went wrong</h1><p role="alert">We could not load this page. Please try again.</p><button className="button" type="button" onClick={reset}>Try again</button></main>;
}
