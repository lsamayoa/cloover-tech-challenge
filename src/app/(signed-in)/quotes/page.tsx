import type { Metadata } from "next";
import { pageNumberSchema } from "@/domain/shared/pagination";
import { pageSession } from "@/server/page-session";
import { QuoteList } from "@/ui/quote-list";
import { QuotePagination } from "@/ui/quote-pagination";

export const metadata: Metadata = { title: "My quotes" };

export default async function MyQuotesPage({ searchParams }: PageProps<"/quotes">) {
  const { scope, user } = await pageSession();
  const parsedPage = pageNumberSchema.safeParse((await searchParams).page ?? "1");
  const result = await scope.quotes.listOwn(user, parsedPage.success ? parsedPage.data : 1);
  return (
    <main className="page review">
      <div className="review-head">
        <div>
          <p className="eyebrow">GreenQuote / My account</p>
          <h1>My quotes</h1>
        </div>
        <p className="muted">{user.fullName} · {user.email}</p>
      </div>
      <QuoteList rows={result.quotes.map(quote => ({ quote }))} total={result.pagination.total} />
      <QuotePagination basePath="/quotes" pagination={result.pagination} />
    </main>
  );
}
