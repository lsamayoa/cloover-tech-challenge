import Link from "next/link";
import type { pageMetadata } from "@/domain/shared/pagination";
import { LinkPending } from "./link-pending";

type Pagination = ReturnType<typeof pageMetadata>;

export function QuotePagination({ basePath, pagination, query }: { basePath: string; pagination: Pagination; query?: string }) {
  const { page, pageSize, total, totalPages } = pagination;
  const href = (target: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", String(target));
    return `${basePath}?${params}`;
  };
  const first = total && page <= totalPages ? (page - 1) * pageSize + 1 : 0;
  const last = first ? Math.min(page * pageSize, total) : 0;
  return <nav className="quote-pagination" aria-label="Quote pages">
    <p>{first ? `Showing ${first}–${last} of ${total} quotes` : total ? `${total} quotes total` : "No quotes to show"}</p>
    <div className="page-links">
      {page > 1 && <Link href={href(page - 1)}>Previous<LinkPending /></Link>}
      <span>Page {page} of {totalPages}</span>
      {page < totalPages && <Link href={href(page + 1)}>Next<LinkPending /></Link>}
    </div>
  </nav>;
}
