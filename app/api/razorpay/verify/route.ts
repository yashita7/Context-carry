import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { confirmPayment } from "@/lib/razorpay";
import { passResponse } from "@/lib/passResponse";

export const runtime = "nodejs";

// Called by the checkout window right after payment.
// 1) checks Razorpay's signature, 2) asks Razorpay's API that the payment is real, for the right plan
// and amount, and captured, 3) returns a signed Pro pass that starts when the payment was made.
export async function POST(req: NextRequest) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) return NextResponse.json({ error: "Payments aren't switched on yet." }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body as Record<string, string>;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return NextResponse.json({ error: "Missing payment details." }, { status: 400 });
  }

  const expected = crypto.createHmac("sha256", keySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(razorpay_signature));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Payment could not be verified." }, { status: 400 });
  }

  try {
    const { payment, plan } = await confirmPayment(razorpay_payment_id, razorpay_order_id);
    return NextResponse.json(await passResponse(payment.id, plan, payment.created_at));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
