import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationError } from "@/application/errors";
import { pageSession } from "@/server/page-session";
import { euro, date } from "@/ui/format";
import { SiteHeader } from "@/ui/site-header";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { scope, user } = await pageSession();
  const id = (await params).id;
  let quote;
  try { quote = await scope.quotes.detail(user, id); }
  catch (error) { if (error instanceof ApplicationError && error.status === 404) notFound(); throw error; }
  return <><SiteHeader user={user} current="new" /><main className="page split"><section className="panel lead"><p className="eyebrow">Quote {quote.id.slice(0, 8)} · {date(quote.createdAt)}</p><h1>Your quote inputs</h1><p className="muted">The information used to calculate this saved pre-qualification result.</p><dl className="input-facts"><div><dt>Full name</dt><dd>{quote.contact.fullName}</dd></div><div><dt>Email</dt><dd>{quote.contact.email}</dd></div><div><dt>Address</dt><dd>{quote.contact.address}</dd></div><div><dt>Monthly consumption</dt><dd>{quote.inputs.monthlyConsumptionKwh} kWh</dd></div><div><dt>System size</dt><dd>{quote.inputs.systemSizeHundredthsKw / 100} kW</dd></div><div><dt>Down payment</dt><dd>{euro(quote.inputs.downPaymentCents)}</dd></div></dl><Link href="/quotes">View all my quotes</Link></section><aside className="preview result-preview"><p className="eyebrow">Pre-qualification result</p><h2>Offered terms</h2><p className="muted">System price {euro(quote.systemPriceCents)} · Amount to finance {euro(quote.principalCents)} · Risk band {quote.riskBand}</p><div className="offers">{quote.offers.map(offer => <div className="offer" key={offer.termYears}><span>{offer.termYears} years · {(offer.aprBasisPoints / 100).toFixed(1)}% APR</span><strong>{euro(offer.monthlyPaymentCents)} / mo</strong><span>Principal {euro(offer.principalCents)}</span></div>)}</div></aside></main></>;
}
