import Link from "next/link";
import type { UserAccount } from "@/domain/auth/model";
import type { Quote } from "@/domain/quote/model";
import { date, euro } from "./format";
import { LinkPending } from "./link-pending";

type Row = { quote: Quote; owner?: UserAccount };

function emptyMessage(admin: boolean, total: number) {
  if (total) return "No quotes on this page.";
  return admin ? "No quotes match this owner search." : "No quotes yet. Create your first quote to see it here.";
}

/** Desktop table and mobile cards; CSS shows one of them per breakpoint. */
export function QuoteList({ rows, admin = false, total = 0 }: { rows: Row[]; admin?: boolean; total?: number }) {
  if (!rows.length) return <p className="notice">{emptyMessage(admin, total)}</p>;
  const size = (quote: Quote) => `${quote.inputs.systemSizeHundredthsKw / 100} kW`;
  return <>
    <div className="table-scroll">
      <table>
        <thead>
          <tr><th>Date</th>{admin && <th>Owner</th>}<th>Size</th><th>Price</th><th>Band</th><th>Details</th></tr>
        </thead>
        <tbody>
          {rows.map(({ quote, owner }) => (
            <tr key={quote.id}>
              <td>{date(quote.createdAt)}</td>
              {admin && <td>{owner?.fullName}<br /><small>{owner?.email}</small></td>}
              <td>{size(quote)}</td>
              <td>{euro(quote.systemPriceCents)}</td>
              <td>{quote.riskBand}</td>
              <td><Link href={`/quotes/${quote.id}`}>View quote<LinkPending /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div className="mobile-rows">
      {rows.map(({ quote, owner }) => (
        <article className="mobile-row" key={quote.id}>
          <strong>{date(quote.createdAt)} · {size(quote)}</strong>
          <span>{euro(quote.systemPriceCents)} · Band {quote.riskBand}{owner ? ` · ${owner.fullName}` : ""}</span>
          <Link href={`/quotes/${quote.id}`}>View quote →<LinkPending /></Link>
        </article>
      ))}
    </div>
  </>;
}
