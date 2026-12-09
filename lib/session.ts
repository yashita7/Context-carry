import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

// Signed-in users get a signed cookie: base64url(payload).signature, signed with PASS_SECRET
// (with its own prefix, so a session can never be passed off as a Pro pass or the other way round).
// No database: the cookie says who you are; usage counts live in the counter store.

export type Session = { sub: string; email: string; name: string; exp: number };

export const SESSION_COOKIE = "cc_session";
export const ANON_COOKIE = "cc_anon";
export const STATE_COOKIE = "cc_oauth";
const SESSION_DAYS = 30;

function secret(): string {
  const s = process.env.PASS_SECRET;
  if (!s || s.length < 32) throw new Error("Set PASS_SECRET (at least 32 characters)");
  return s;
}

function sign(kind: string, data: string): string {
  return crypto.createHmac("sha256", secret()).update(`${kind}:${data}`).digest("base64url");
}

export function seal(kind: string, payload: unknown): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(kind, body)}`;
}

export function unseal<T>(kind: string, token: string | undefined | null): T | null {
  if (!token || token.length > 2000) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  let expected: string;
  try {
    expected = sign(kind, body);
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString()) as T;
  } catch {
    return null;
  }
}

export function readSession(req: NextRequest): Session | null {
  const s = unseal<Session>("session", req.cookies.get(SESSION_COOKIE)?.value);
  return s && s.exp > Date.now() && typeof s.sub === "string" && typeof s.email === "string" ? s : null;
}

export function writeSession(res: NextResponse, user: { sub: string; email: string; name: string }) {
  const s: Session = { ...user, exp: Date.now() + SESSION_DAYS * 86400_000 };
  res.cookies.set(SESSION_COOKIE, seal("session", s), cookieOpts(SESSION_DAYS * 86400));
}

export function cookieOpts(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** Only allow returning to a page on this site (never an outside link). */
export function safeReturn(path: string | null | undefined): string {
  return path && path.startsWith("/") && !path.startsWith("//") ? path : "/";
}
