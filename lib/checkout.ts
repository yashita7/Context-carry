"use client";

import { USD_PAYMENTS } from "./config";
import type { Currency, PlanId } from "./config";

export type Pass = { token: string; plan: PlanId; exp: number; left: number; resetsAt: number; paymentId: string };

const PASS_KEY = "cc_pro_v3";
const EVENT = "cc:pass";

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

/** Visitors in India see rupees (UPI works); everyone else sees dollars. */
export function detectCurrency(): Currency {
  if (!USD_PAYMENTS) return "INR";
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "INR";
  } catch {}
  return "USD";
}

export function loadPass(): Pass | null {
  try {
    const raw = localStorage.getItem(PASS_KEY);
    const p = raw ? (JSON.parse(raw) as Pass) : null;
    if (p && p.exp > Date.now()) return p;
    localStorage.removeItem(PASS_KEY);
  } catch {}
  return null;
}

export function savePass(p: Pass | null) {
  try {
    if (p) localStorage.setItem(PASS_KEY, JSON.stringify(p));
    else localStorage.removeItem(PASS_KEY);
  } catch {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: p }));
}

export function onPassChange(cb: (p: Pass | null) => void) {
  const h = (e: Event) => cb((e as CustomEvent).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

function loadScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/** Opens Razorpay checkout. Resolves with the new pass, or null if the person closed the window. */
export async function buyPlan(plan: PlanId, currency: Currency): Promise<Pass | null> {
  if (!(await loadScript())) throw new Error("Couldn't load the payment window. Check your connection.");
  const res = await fetch("/api/razorpay/order", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ plan, currency }),
  });
  const order = await res.json().catch(() => ({}));
  if (res.status === 401 && order.needsSignIn) {
    // Pro is tied to a Google account: sign in, then come back to the plans.
    window.location.href = `/api/auth/google?return=${encodeURIComponent("/#pricing")}`;
    return null;
  }
  if (!res.ok) throw new Error(order.error || "Couldn't start the payment.");

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: "Context Carry",
      description: plan === "yearly" ? "Pro, 1 year" : "Pro, 30 days",
      theme: { color: "#1a86ec" },
      prefill: order.email ? { email: order.email } : undefined,
      modal: { ondismiss: () => resolve(null) },
      handler: async (resp: Record<string, string>) => {
        const v = await fetch("/api/razorpay/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(resp),
        });
        const data = await v.json().catch(() => ({}));
        if (!v.ok) {
          reject(new Error(`${data.error || "Payment couldn't be confirmed."} If money was taken, use "Restore a purchase" with payment ID ${resp.razorpay_payment_id}.`));
          return;
        }
        savePass(data as Pass);
        resolve(data as Pass);
      },
    });
    rzp.open();
  });
}

export async function restorePurchase(paymentId: string, email: string): Promise<Pass> {
  const res = await fetch("/api/razorpay/restore", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ paymentId, email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Couldn't restore that purchase.");
  savePass(data as Pass);
  return data as Pass;
}
