import Link from "next/link";

// Renders inside the signed-in layout, which already shows the header. Static, like the root `forbidden.tsx`.
export default function Forbidden() {
  return (
    <main className="page review">
      <h1>Access denied</h1>
      <p role="alert">You do not have access to this page.</p>
      <Link href="/quotes">Go to my quotes</Link>
    </main>
  );
}
