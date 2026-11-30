import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { ApplicationError } from "@/domain/shared/errors";
import { pageNumberSchema } from "@/domain/shared/pagination";
import { pageSession } from "@/server/page-session";
import { QuoteList } from "@/ui/quote-list";
import { QuotePagination } from "@/ui/quote-pagination";

export const metadata: Metadata = { title: "Admin quotes" };

export default async function AdminQuotesPage({ searchParams }: PageProps<"/admin/quotes">) {
  const { scope, user } = await pageSession();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q : "";
  const parsedPage = pageNumberSchema.safeParse(params.page ?? "1");
  let result;
  try { result = await scope.quotes.listAdmin(user, query, parsedPage.success ? parsedPage.data : 1); }
  catch (error) {
    if (error instanceof ApplicationError && error.status === 403) forbidden();
    throw error;
  }
  return (
    <main className="page review">
      <div className="review-head">
        <div>
          <p className="eyebrow">GreenQuote / Administration</p>
          <h1>Admin quotes</h1>
        </div>
        <p className="muted">{user.fullName} · Admin</p>
      </div>
      <form action="/admin/quotes" method="get" className="search-form">
        <label htmlFor="q">Search by owner name or email</label>
        <div>
          <input id="q" name="q" type="search" defaultValue={query} placeholder="Name or email" />
          <button className="button secondary" type="submit">Search</button>
        </div>
      </form>
      <QuoteList rows={result.quotes} admin total={result.pagination.total} />
      <QuotePagination basePath="/admin/quotes" pagination={result.pagination} query={query} />
    </main>
  );
}
