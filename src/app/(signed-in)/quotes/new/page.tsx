import type { Metadata } from "next";
import { pageSession } from "@/server/page-session";
import { QuoteForm } from "@/ui/quote-form";

export const metadata: Metadata = { title: "New quote" };

export default async function NewQuotePage() {
  const { user } = await pageSession();
  return <main className="page split"><QuoteForm fullName={user.fullName} email={user.email} /></main>;
}
