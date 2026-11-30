"use client";

import { useMemo, useRef, useState } from "react";
import type { Offer, RiskBand } from "@/domain/quote/model";
import { quoteDomainService } from "@/domain/quote/service";
import { euro } from "./format";

type Props = {
  offers: readonly [Offer, Offer, Offer];
  systemPriceCents: number;
  principalCents: number;
  riskBand: RiskBand;
};

export function OfferSchedule({ offers, systemPriceCents, principalCents, riskBand }: Props) {
  const [selectedTerm, setSelectedTerm] = useState<Offer["termYears"]>(offers[1].termYears);
  const scheduleRef = useRef<HTMLElement>(null);
  const selectedOffer = offers.find(offer => offer.termYears === selectedTerm) ?? offers[0];
  // Up to 360 rows: compute once per selected term, not on every render.
  const { schedule, years } = useMemo(() => {
    const schedule = quoteDomainService.amortize(selectedOffer);
    const years = Array.from({ length: selectedOffer.termYears }, (_, year) => schedule.rows.slice(year * 12, (year + 1) * 12));
    return { schedule, years };
  }, [selectedOffer]);

  function showTerm(term: Offer["termYears"], scroll = false) {
    setSelectedTerm(term);
    if (scroll) requestAnimationFrame(() => scheduleRef.current?.scrollIntoView({ behavior: "smooth" }));
  }

  return <>
    <aside className="preview result-preview">
      <p className="eyebrow">Pre-qualification result</p>
      <h2>Offered terms</h2>
      <p className="muted">System price {euro(systemPriceCents)} · Amount to finance {euro(principalCents)} · Risk band {riskBand}</p>
      <div className="offers">{offers.map(offer => <div className={`offer ${offer.termYears === selectedTerm ? "offer-selected" : ""}`} key={offer.termYears}>
        <span>{offer.termYears} years · {(offer.aprBasisPoints / 100).toFixed(1)}% APR</span>
        <strong>{euro(offer.monthlyPaymentCents)} / mo</strong>
        <span>Principal {euro(offer.principalCents)}</span>
        <button type="button" className="offer-schedule-link" onClick={() => showTerm(offer.termYears, true)} aria-controls="amortization-schedule">
          {offer.termYears === selectedTerm ? "Viewing schedule ↓" : "View schedule ↓"}
          <span className="sr-only"> for {offer.termYears} years</span>
        </button>
      </div>)}</div>
    </aside>
    <section className="amortization" id="amortization-schedule" ref={scheduleRef} aria-labelledby="schedule-title">
      <div className="schedule-heading">
        <div><p className="eyebrow">Payment details</p><h2 id="schedule-title">Monthly amortization schedule</h2><p className="muted">Select an offered term to see every payment.</p></div>
        <span className="muted">{selectedOffer.termYears} years · {(selectedOffer.aprBasisPoints / 100).toFixed(1)}% APR</span>
      </div>
      <div className="schedule-terms" role="group" aria-label="Choose an offer">
        {offers.map(offer => <button key={offer.termYears} type="button" aria-pressed={offer.termYears === selectedTerm} onClick={() => showTerm(offer.termYears)}>{offer.termYears} years</button>)}
      </div>
      <div className="schedule-summary">
        <div><span>Starting balance</span><strong>{euro(selectedOffer.principalCents)}</strong></div>
        <div><span>Regular payment</span><strong>{euro(selectedOffer.monthlyPaymentCents)}</strong></div>
        <div><span>Total interest</span><strong>{euro(schedule.totalInterestCents)}</strong></div>
        <div><span>Total paid</span><strong>{euro(schedule.totalPaidCents)}</strong></div>
      </div>
      <div className="schedule-table-scroll">
        <table className="schedule-table">
          <thead><tr><th scope="col">Month</th><th scope="col">Payment</th><th scope="col">Principal</th><th scope="col">Interest</th><th scope="col">Balance</th></tr></thead>
          <tbody>{schedule.rows.map(row => <tr key={row.month}><td>{row.month}</td><td>{euro(row.paymentCents)}</td><td>{euro(row.principalCents)}</td><td>{euro(row.interestCents)}</td><td>{euro(row.balanceCents)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th><td>{euro(schedule.totalPaidCents)}</td><td>{euro(selectedOffer.principalCents)}</td><td>{euro(schedule.totalInterestCents)}</td><td>{euro(0)}</td></tr></tfoot>
        </table>
      </div>
      <div className="schedule-years">{years.map((rows, year) => <section className="schedule-year" key={year}>
        <h3>Year {year + 1} · ending balance {euro(rows.at(-1)?.balanceCents ?? 0)}</h3>
        {rows.map(row => <div className="schedule-payment" key={row.month}>
          <strong>{String(row.month).padStart(2, "0")}</strong>
          <div><small>Payment</small>{euro(row.paymentCents)}</div>
          <div><small>Principal</small>{euro(row.principalCents)}</div>
          <div><small>Interest</small>{euro(row.interestCents)}</div>
          <div><small>Balance</small>{euro(row.balanceCents)}</div>
        </div>)}
      </section>)}</div>
      <p className="schedule-note">Illustrative values from this saved Offer. The final payment adjusts to clear the balance exactly.</p>
    </section>
  </>;
}
