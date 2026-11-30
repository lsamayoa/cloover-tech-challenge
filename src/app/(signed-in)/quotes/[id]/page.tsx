import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationError } from "@/domain/shared/errors";
import { pageSession } from "@/server/page-session";
import { date, euro } from "@/ui/format";
import { OfferSchedule } from "@/ui/offer-schedule";

// Static on purpose: a title built from the quote would load it a second time, outside the page's error handling.
export const metadata: Metadata = { title: "Saved quote" };

export default async function QuoteDetailPage({ params }: PageProps<"/quotes/[id]">) {
  const { scope, user } = await pageSession();
  const { id } = await params;
  let quote;
  try { quote = await scope.quotes.detail(user, id); }
  catch (error) { if (error instanceof ApplicationError && error.status === 404) notFound(); throw error; }
  const facts = [
    ["Full name", quote.contact.fullName],
    ["Email", quote.contact.email],
    ["Address", quote.contact.address],
    ["Monthly consumption", `${quote.inputs.monthlyConsumptionKwh} kWh`],
    ["System size", `${quote.inputs.systemSizeHundredthsKw / 100} kW`],
    ["Down payment", euro(quote.inputs.downPaymentCents)],
  ];
  return (
    <main className="page split">
      <section className="panel lead">
        <p className="eyebrow">Quote {quote.id.slice(0, 8)} · {date(quote.createdAt)}</p>
        <h1>Your quote inputs</h1>
        <p className="muted">The information used to calculate this saved pre-qualification result.</p>
        <dl className="input-facts">
          {facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
        </dl>
        <Link href="/quotes">View all my quotes</Link>
      </section>
      <OfferSchedule offers={quote.offers} systemPriceCents={quote.systemPriceCents} principalCents={quote.principalCents} riskBand={quote.riskBand} />
    </main>
  );
}
