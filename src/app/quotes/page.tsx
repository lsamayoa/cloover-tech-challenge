import { pageSession } from "@/server/page-session";
import { QuoteList } from "@/ui/quote-list";
import { SiteHeader } from "@/ui/site-header";
import { pageNumberSchema } from "@/domain/shared/pagination";
import { QuotePagination } from "@/ui/quote-pagination";

export default async function MyQuotesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { scope, user } = await pageSession();
  const parsedPage = pageNumberSchema.safeParse((await searchParams).page ?? "1");
  const result = await scope.quotes.listOwn(user, parsedPage.success ? parsedPage.data : 1);
  const rows = result.quotes.map(quote => ({ quote }));
  return <><SiteHeader user={user} current="quotes" /><main className="page review"><div className="review-head"><div><p className="eyebrow">GreenQuote / My account</p><h1>My quotes</h1></div><p className="muted">{user.fullName} · {user.email}</p></div><QuoteList rows={rows} total={result.pagination.total} /><QuotePagination basePath="/quotes" pagination={result.pagination} /></main></>;
}
