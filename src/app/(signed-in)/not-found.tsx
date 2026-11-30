import Link from "next/link";

// Renders inside the signed-in layout, which already shows the header. Static, like the root `not-found.tsx`.
export default function NotFound() {
  return (
    <main className="page review">
      <h1>Page not found</h1>
      <p className="muted">The quote you are looking for does not exist, or it belongs to another account.</p>
      <Link href="/quotes">Go to my quotes</Link>
    </main>
  );
}
