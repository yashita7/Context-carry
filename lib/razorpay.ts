import { PLANS, PlanId, Currency, isPlan } from "./config";

function auth() {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) return null;
  return "Basic " + Buffer.from(`${id}:${secret}`).toString("base64");
}

export const paymentsConfigured = () => !!auth();

type Payment = {
  id: string;
  order_id: string | null;
  status: string;
  amount: number;
  currency: string;
  email?: string;
  created_at: number; // unix seconds
};

async function rzp(path: string, init?: RequestInit) {
  const a = auth();
  if (!a) throw new Error("Payments are not configured yet.");
  const res = await fetch(`${process.env.RAZORPAY_API_BASE || "https://api.razorpay.com/v1"}${path}`, {
    ...init,
    headers: { authorization: a, "content-type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("Razorpay API error", res.status, data?.error?.code || "");
    throw new Error("Couldn't confirm the payment with Razorpay.");
  }
  return data;
}

/** The amount always comes from the server's price table, never from the browser. */
export async function createOrder(plan: PlanId, currency: Currency, account?: { sub: string; email: string }) {
  return rzp("/orders", {
    method: "POST",
    body: JSON.stringify({
      amount: PLANS[plan].price[currency],
      currency,
      receipt: `cc_${plan}_${Date.now()}`,
      // The Google account that bought it, so Pro can follow the account across devices.
      notes: { product: "context-carry-pro", plan, ...(account ? { account: account.sub, email: account.email } : {}) },
    }),
  });
}

/**
 * Asks Razorpay directly whether this payment is real, for our product, for the right plan and amount.
 * Captures it if it was only authorised (uncaptured payments get auto-refunded).
 */
export async function confirmPayment(paymentId: string, expectedOrderId?: string): Promise<{ payment: Payment; plan: PlanId }> {
  if (!/^pay_[A-Za-z0-9]{8,30}$/.test(paymentId)) throw new Error("That doesn't look like a Razorpay payment ID.");
  let p: Payment = await rzp(`/payments/${paymentId}`);

  if (expectedOrderId && p.order_id !== expectedOrderId) throw new Error("Payment doesn't match this order.");
  if (!p.order_id) throw new Error("This payment isn't for Context Carry.");

  const order = await rzp(`/orders/${p.order_id}`);
  const plan = order?.notes?.plan;
  if (order?.notes?.product !== "context-carry-pro" || !isPlan(plan)) throw new Error("This payment isn't for Context Carry.");

  const currency = p.currency as Currency;
  if (currency !== "USD" && currency !== "INR") throw new Error("Payment currency isn't supported.");
  if (p.amount !== PLANS[plan].price[currency]) throw new Error("Payment amount doesn't match the plan.");

  if (p.status === "authorized") {
    p = await rzp(`/payments/${paymentId}/capture`, {
      method: "POST",
      body: JSON.stringify({ amount: p.amount, currency: p.currency }),
    });
  }
  if (p.status !== "captured") throw new Error(`Payment is ${p.status}, not completed.`);
  return { payment: p, plan };
}
