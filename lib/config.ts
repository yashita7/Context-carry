// Product knobs in one place. Cost notes are in the README.

// Free tier: a taste, not a product. Enough to see it work.
export const FREE_CHAR_LIMIT = 20_000; // ~5k tokens, a short-to-medium chat
export const FREE_DAILY_RUNS = 3; // per IP per day
// Hard ceiling on free handoffs across ALL users per day, so a viral post can't drain your API bill.
export const GLOBAL_FREE_DAILY_CAP = Number(process.env.GLOBAL_FREE_DAILY_CAP || 30);

// Pro: paid passes. Not auto-renewing subscriptions: people buy again when the pass ends.
export const PRO_CHAR_LIMIT = 300_000; // ~75k tokens, very long chats
export const PERIOD_DAYS = 30; // usage resets every 30 days from purchase

export type PlanId = "monthly" | "yearly";
export type Currency = "USD" | "INR";

// Prices are in the smallest unit: cents for USD, paise for INR.
export const PLANS: Record<PlanId, { name: string; days: number; runsPerPeriod: number; price: Record<Currency, number> }> = {
  monthly: { name: "Pro monthly", days: 30, runsPerPeriod: 100, price: { USD: 500, INR: 19_900 } },
  yearly: { name: "Pro yearly", days: 365, runsPerPeriod: 100, price: { USD: 3_600, INR: 1_49_900 } },
};

export const isPlan = (p: unknown): p is PlanId => p === "monthly" || p === "yearly";
export const isCurrency = (c: unknown): c is Currency => c === "USD" || c === "INR";

export function formatPrice(minor: number, currency: Currency): string {
  const major = minor / 100;
  return currency === "USD"
    ? `$${Number.isInteger(major) ? major : major.toFixed(2)}`
    : `₹${Math.round(major).toLocaleString("en-IN")}`;
}

// Hard cap on request size, checked before the body is read.
export const MAX_BODY_BYTES = 2_000_000;

/** Gemini's free tier is in use on the live site: Google may use what's sent. The site says so to users. */
export const GEMINI_FREE_TIER = process.env.NEXT_PUBLIC_GEMINI_FREE_TIER === "1";

/** Pro can be bought. Off until Razorpay is approved: the site then shows "Pro coming soon". Set when building. */
export const PAYMENTS_LIVE = process.env.NEXT_PUBLIC_PAYMENTS_LIVE === "1";

/** Handoffs someone can make before signing in. Counted per browser, once ever. */
export const ANON_FREE_TRIES = 2;
/** Loose guard per network (IP) per day for not-signed-in use, so incognito windows can't drain the free quota. */
export const ANON_IP_DAILY = Number(process.env.ANON_IP_DAILY || 20);

/** $ payments need Razorpay's separate international approval. Until it's on, prices and checkout are in ₹ only. */
export const USD_PAYMENTS = process.env.NEXT_PUBLIC_USD_PAYMENTS === "1";
