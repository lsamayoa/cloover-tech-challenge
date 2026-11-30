import Link from "next/link";
import type { Quote } from "@/domain/quote/model";
import type { UserAccount } from "@/domain/auth/model";
import { date, euro } from "./format";

export function QuoteList({ rows, admin = false, total = 0 }: { rows: Array<{ quote: Quote; owner?: UserAccount }>; admin?: boolean; total?: number }) {
  if (!rows.length) return <p className="notice">{total ? "No quotes on this page." : admin ? "No quotes match this owner search." : "No quotes yet. Create your first quote to see it here."}</p>;
  return <><div className="table-scroll"><table><thead><tr><th>Date</th>{admin && <th>Owner</th>}<th>Size</th><th>Price</th><th>Band</th><th>Details</th></tr></thead><tbody>{rows.map(({ quote, owner }) => <tr key={quote.id}><td>{date(quote.createdAt)}</td>{admin && <td>{owner?.fullName}<br /><small>{owner?.email}</small></td>}<td>{quote.inputs.systemSizeHundredthsKw / 100} kW</td><td>{euro(quote.systemPriceCents)}</td><td>{quote.riskBand}</td><td><Link href={`/quotes/${quote.id}`}>View quote</Link></td></tr>)}</tbody></table></div><div className="mobile-rows">{rows.map(({ quote, owner }) => <article className="mobile-row" key={quote.id}><strong>{date(quote.createdAt)} · {quote.inputs.systemSizeHundredthsKw / 100} kW</strong><span>{euro(quote.systemPriceCents)} · Band {quote.riskBand}{owner ? ` · ${owner.fullName}` : ""}</span><Link href={`/quotes/${quote.id}`}>View quote →</Link></article>)}</div></>;
}
