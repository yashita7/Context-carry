"use client";

import { useEffect, useState } from "react";
import Icon from "./Icon";
import { PLANS, FREE_CHAR_LIMIT, FREE_DAILY_RUNS, PRO_CHAR_LIMIT, USD_PAYMENTS, formatPrice, type Currency, type PlanId } from "@/lib/config";
import { PAYMENTS_LIVE } from "@/lib/config";
import { buyPlan, detectCurrency, loadPass, onPassChange, type Pass } from "@/lib/checkout";

export default function Pricing() {
  const [currency, setCurrency] = useState<Currency>("USD");
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);

  useEffect(() => {
    setCurrency(detectCurrency());
    setPass(loadPass());
    return onPassChange(setPass);
  }, []);

  async function buy(plan: PlanId) {
    setError(null);
    setBusy(plan);
    try {
      await buyPlan(plan, currency);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const monthly = PLANS.monthly.price[currency];
  const yearly = PLANS.yearly.price[currency];
  const yearlyPerMonth = formatPrice(Math.round(yearly / 12), currency);
  const saving = Math.round((1 - yearly / (monthly * 12)) * 100);

  return (
    <>
      {USD_PAYMENTS ? (
        <div className="currency-toggle" role="group" aria-label="Currency">
          {(["USD", "INR"] as Currency[]).map((c) => (
            <button key={c} aria-pressed={currency === c} onClick={() => setCurrency(c)}>
              {c === "USD" ? "$ USD" : "₹ INR"}
            </button>
          ))}
        </div>
      ) : (
        <p className="plans-fine currency-note">Prices in ₹. Pay with UPI or any card. Paying in $ opens soon.</p>
      )}

      <div className="plans plans-3">
        <div className="plan">
          <h3>Free</h3>
          <p className="price">{formatPrice(0, currency)}</p>
          <p className="plan-desc">Try it on a few chats</p>
          <ul>
            <li><Icon name="check" size={18} /> {FREE_DAILY_RUNS} handoffs a day</li>
            <li><Icon name="check" size={18} /> Chats up to {FREE_CHAR_LIMIT.toLocaleString("en-IN")} characters</li>
            <li><Icon name="check" size={18} /> Secrets removed before sending</li>
            <li><Icon name="check" size={18} /> First 2 without signing in</li>
          </ul>
          <a href="#tool" className="secondary cta-link full">Start free</a>
        </div>

        <div className="plan plan-featured">
          <span className="plan-badge">Most popular</span>
          <h3>Pro monthly</h3>
          <p className="price">{formatPrice(monthly, currency)} <small>/ 30 days</small></p>
          <p className="plan-desc">For people who switch AIs often</p>
          <ul>
            <li><Icon name="check" size={18} /> {PLANS.monthly.runsPerPeriod} handoffs every 30 days</li>
            <li><Icon name="check" size={18} /> Long chats, up to {PRO_CHAR_LIMIT.toLocaleString("en-IN")} characters</li>
            <li><Icon name="check" size={18} /> No daily limit</li>
            <li><Icon name="check" size={18} /> Doesn&apos;t auto-renew. Buy again when you need it.</li>
          </ul>
          <button className="cta full" onClick={() => buy("monthly")} disabled={!PAYMENTS_LIVE || !!busy || !!pass}>
            {!PAYMENTS_LIVE ? "Pro coming soon" : busy === "monthly" ? "Opening payment…" : pass ? "You're on Pro" : `Go Pro for ${formatPrice(monthly, currency)}`}
          </button>
        </div>

        <div className="plan">
          <span className="plan-badge plan-badge-soft">Save {saving}%</span>
          <h3>Pro yearly</h3>
          <p className="price">{formatPrice(yearly, currency)} <small>/ year</small></p>
          <p className="plan-desc">That&apos;s {yearlyPerMonth} a month</p>
          <ul>
            <li><Icon name="check" size={18} /> Everything in Pro monthly</li>
            <li><Icon name="check" size={18} /> {PLANS.yearly.runsPerPeriod} handoffs every 30 days, for 12 months</li>
            <li><Icon name="check" size={18} /> One payment, no renewals</li>
          </ul>
          <button className="secondary full" onClick={() => buy("yearly")} disabled={!PAYMENTS_LIVE || !!busy || !!pass}>
            {!PAYMENTS_LIVE ? "Coming soon" : busy === "yearly" ? "Opening payment…" : pass ? "You're on Pro" : `Get a year for ${formatPrice(yearly, currency)}`}
          </button>
        </div>
      </div>

      {error && <p className="alert pricing-alert" role="alert">{error}</p>}
      {PAYMENTS_LIVE ? (
        <p className="plans-fine">
          Full refund within 7 days if it didn&apos;t work for you.{" "}
          Already paid? <a href="#restore">Restore a purchase</a>
        </p>
      ) : (
        <p className="plans-fine">Pro opens in a few days. The free plan works right now.</p>
      )}
    </>
  );
}
