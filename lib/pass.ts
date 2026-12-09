import crypto from "node:crypto";
import { PERIOD_DAYS, PLANS, PlanId, isPlan } from "./config";

// A Pro pass is a signed token: base64url(payload).signature
// The signature proves we issued it. Usage is counted on the server per payment ID and per
// 30-day period, so copying a pass to another browser shares the same allowance.

export type PassPayload = { pid: string; plan: PlanId; iat: number; exp: number };

const DAY = 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.PASS_SECRET;
  if (!s || s.length < 32) throw new Error("Set PASS_SECRET (at least 32 characters)");
  return s;
}

function sign(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

/** iat = when the payment was made, so restoring a pass never extends it. */
export function issuePass(paymentId: string, plan: PlanId, paidAt: number) {
  const payload: PassPayload = { pid: paymentId, plan, iat: paidAt, exp: paidAt + PLANS[plan].days * DAY };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { token: `${body}.${sign(body)}`, ...payload };
}

export function readPass(token: string | null | undefined): PassPayload | null {
  if (!token || token.length > 1000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as PassPayload;
    return p.exp > Date.now() && typeof p.pid === "string" && isPlan(p.plan) ? p : null;
  } catch {
    return null;
  }
}

/** Which 30-day period of the pass we're in, and when it resets. */
export function currentPeriod(p: PassPayload) {
  const len = PERIOD_DAYS * DAY;
  const index = Math.max(0, Math.floor((Date.now() - p.iat) / len));
  const resetsAt = Math.min(p.iat + (index + 1) * len, p.exp);
  return { index, resetsAt, key: `used:${p.pid}:${index}`, ttlSeconds: Math.ceil((resetsAt - Date.now()) / 1000) + 86_400 };
}
