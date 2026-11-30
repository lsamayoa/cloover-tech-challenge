import { pageSession } from "@/server/page-session";
import { ApplicationError } from "@/application/errors";
import { QuoteList } from "@/ui/quote-list";
import { SiteHeader } from "@/ui/site-header";

export default async function AdminQuotesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { scope, user } = await pageSession();
  const query = (await searchParams).q ?? "";
  let rows;
  try { rows = await scope.quotes.listAdmin(user, query); }
  catch (error) {
    if (error instanceof ApplicationError && error.status === 403) return <><SiteHeader user={user} /><main className="page review"><h1>Access denied</h1><p role="alert">You do not have access to Admin quotes.</p></main></>;
    throw error;
  }
  return <><SiteHeader user={user} current="admin" /><main className="page review"><div className="review-head"><div><p className="eyebrow">GreenQuote / Administration</p><h1>Admin quotes</h1></div><p className="muted">{user.fullName} · Admin</p></div><form action="/admin/quotes" method="get" className="search-form"><label htmlFor="q">Search by owner name or email</label><div><input id="q" name="q" type="search" defaultValue={query} placeholder="Name or email" /><button className="button secondary" type="submit">Search</button></div></form><QuoteList rows={rows} admin /></main></>;
}
