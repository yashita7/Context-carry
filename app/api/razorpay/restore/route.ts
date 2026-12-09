import { NextRequest, NextResponse } from "next/server";
import { confirmPayment } from "@/lib/razorpay";
import { passResponse } from "@/lib/passResponse";
import { incr } from "@/lib/store";

export const runtime = "nodejs";

// For people who paid but closed the tab, cleared their browser, or switched devices.
// Needs the payment ID (from Razorpay's email receipt) AND the email used at checkout.
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const tries = await incr(`restore:${ip}`, 3600);
  if (tries > 10) return NextResponse.json({ error: "Too many attempts. Try again in an hour." }, { status: 429 });

  const { paymentId, email } = (await req.json().catch(() => ({}))) as { paymentId?: string; email?: string };
  if (!paymentId || !email) {
    return NextResponse.json({ error: "Enter the payment ID and the email you paid with." }, { status: 400 });
  }

  try {
    const { payment, plan } = await confirmPayment(paymentId.trim());
    if (!payment.email || payment.email.toLowerCase() !== email.trim().toLowerCase()) {
      return NextResponse.json({ error: "That email doesn't match this payment." }, { status: 400 });
    }
    const out = await passResponse(payment.id, plan, payment.created_at);
    if (out.exp < Date.now()) return NextResponse.json({ error: "This Pro pass has ended. You can buy a new one." }, { status: 400 });
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
