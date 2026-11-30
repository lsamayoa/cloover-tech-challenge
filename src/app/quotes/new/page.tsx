import { pageSession } from "@/server/page-session";
import { SiteHeader } from "@/ui/site-header";
import { QuoteForm } from "@/ui/quote-form";

export default async function NewQuotePage() {
  const { user } = await pageSession();
  return <><SiteHeader user={user} current="new" /><main className="page split"><QuoteForm fullName={user.fullName} email={user.email} /></main></>;
}
