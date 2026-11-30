import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationError } from "@/domain/shared/errors";
import { pageSession } from "@/server/page-session";
import { euro, date } from "@/ui/format";
import { SiteHeader } from "@/ui/site-header";
import { OfferSchedule } from "@/ui/offer-schedule";

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { scope, user } = await pageSession();
  const id = (await params).id;
  let quote;
  try { quote = await scope.quotes.detail(user, id); }
  catch (error) { if (error instanceof ApplicationError && error.status === 404) notFound(); throw error; }
  return <><SiteHeader user={user} current="new" /><main className="page split"><section className="panel lead"><p className="eyebrow">Quote {quote.id.slice(0, 8)} · {date(quote.createdAt)}</p><h1>Your quote inputs</h1><p className="muted">The information used to calculate this saved pre-qualification result.</p><dl className="input-facts"><div><dt>Full name</dt><dd>{quote.contact.fullName}</dd></div><div><dt>Email</dt><dd>{quote.contact.email}</dd></div><div><dt>Address</dt><dd>{quote.contact.address}</dd></div><div><dt>Monthly consumption</dt><dd>{quote.inputs.monthlyConsumptionKwh} kWh</dd></div><div><dt>System size</dt><dd>{quote.inputs.systemSizeHundredthsKw / 100} kW</dd></div><div><dt>Down payment</dt><dd>{euro(quote.inputs.downPaymentCents)}</dd></div></dl><Link href="/quotes">View all my quotes</Link></section><OfferSchedule offers={quote.offers} systemPriceCents={quote.systemPriceCents} principalCents={quote.principalCents} riskBand={quote.riskBand} /></main></>;
}
