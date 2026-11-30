import { pageSession } from "@/server/page-session";
import { QuoteList } from "@/ui/quote-list";
import { SiteHeader } from "@/ui/site-header";

export default async function MyQuotesPage() {
  const { scope, user } = await pageSession();
  const rows = (await scope.quotes.listOwn(user)).map(quote => ({ quote }));
  return <><SiteHeader user={user} current="quotes" /><main className="page review"><div className="review-head"><div><p className="eyebrow">GreenQuote / My account</p><h1>My quotes</h1></div><p className="muted">{user.fullName} · {user.email}</p></div><QuoteList rows={rows} /></main></>;
}
