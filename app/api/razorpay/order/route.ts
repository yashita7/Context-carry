import { NextRequest, NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import { createOrder, paymentsConfigured } from "@/lib/razorpay";
import { isCurrency, isPlan, USD_PAYMENTS } from "@/lib/config";

export const runtime = "nodejs";

// The order is created on the server with the price from lib/config.ts, so it can't be changed in the browser.
export async function POST(req: NextRequest) {
  if (!paymentsConfigured() || process.env.NEXT_PUBLIC_PAYMENTS_LIVE !== "1") {
    return NextResponse.json({ error: "Payments aren't switched on yet." }, { status: 503 });
  }
  const { plan, currency } = (await req.json().catch(() => ({}))) as { plan?: unknown; currency?: unknown };
  if (!isPlan(plan) || !isCurrency(currency)) {
    return NextResponse.json({ error: "Pick a plan." }, { status: 400 });
  }
  if (currency === "USD" && !USD_PAYMENTS) {
    return NextResponse.json({ error: "Payments in $ open soon. For now you can pay in ₹ (UPI or card)." }, { status: 400 });
  }
  const user = readSession(req);
  if (!user) return NextResponse.json({ error: "Sign in with Google first, so Pro works on all your devices.", needsSignIn: true }, { status: 401 });
  try {
    const order = await createOrder(plan, currency, user);
    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      email: user.email,
    });
  } catch {
    return NextResponse.json({ error: "Couldn't start the payment. Try again." }, { status: 502 });
  }
}
