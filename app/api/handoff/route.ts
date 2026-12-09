import { NextRequest, NextResponse } from "next/server";
import type { Mode, Target } from "@/lib/prompt";
import { writeHandoff } from "@/lib/handoff";
import { redact } from "@/lib/redact";
import { cleanChat } from "@/lib/clean";
import { readPass, currentPeriod } from "@/lib/pass";
import { incr, storeConfigured, getText, setText } from "@/lib/store";
import { SAMPLE_CHAT } from "@/lib/sample";
import { ANON_COOKIE, cookieOpts, readSession } from "@/lib/session";
import crypto from "node:crypto";
import {
  ANON_FREE_TRIES,
  ANON_IP_DAILY,
  FREE_CHAR_LIMIT,
  FREE_DAILY_RUNS,
  GLOBAL_FREE_DAILY_CAP,
  MAX_BODY_BYTES,
  PLANS,
  PRO_CHAR_LIMIT,
} from "@/lib/config";

export const runtime = "nodejs";
// Long chats on Gemini's free tier can take minutes. 300s needs Vercel Pro or Fluid compute.
export const maxDuration = 300;

const DAY = 24 * 60 * 60;

// The built-in example ("Try an example") never uses a free try. Its handoff is written once,
// cached for a week, and served to everyone who clicks the example without changing it.
const norm = (s: string) => redact(cleanChat(s).text).text.trim();
const SAMPLE_NORMALISED = norm(norm(SAMPLE_CHAT));
const SAMPLE_CACHE_VERSION = "v1";

export async function POST(req: NextRequest) {
  // Refuse oversized bodies before reading them.
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BODY_BYTES) return NextResponse.json({ error: "That's too large to process." }, { status: 413 });

  // Without a shared counter store, limits can't be enforced in production, and your API bill is exposed.
  if (process.env.NODE_ENV === "production" && !storeConfigured() && process.env.LLM_PROVIDER !== "mock") {
    console.error("UPSTASH_REDIS_REST_URL / TOKEN not set: refusing to run without limits");
    return NextResponse.json({ error: "The site isn't fully set up yet. Try again later." }, { status: 503 });
  }

  let body: { chat?: unknown; mode?: unknown; target?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  // The browser already removes secrets before sending. Doing it again here is a safety net
  // for anything that calls this API directly. Already-hidden [REDACTED_*] values are left alone.
  // Same clean-up as the browser (speaker labels, app clutter); it changes nothing on text that's already clean.
  const chat = typeof body.chat === "string" ? redact(cleanChat(body.chat).text).text.trim() : "";
  const mode: Mode = body.mode === "second-opinion" ? "second-opinion" : "continue";
  const target: Target = ["claude", "chatgpt", "gemini"].includes(body.target as string)
    ? (body.target as Target)
    : "any";

  if (chat.length < 200) {
    return NextResponse.json(
      { error: "That's too short to need a handoff. Paste the whole conversation." },
      { status: 400 }
    );
  }

  if (chat === SAMPLE_NORMALISED) {
    const key = `sample:${SAMPLE_CACHE_VERSION}:${mode}`;
    try {
      const cached = await getText(key).catch(() => null);
      if (cached) {
        const c = JSON.parse(cached);
        return NextResponse.json({ ...c, sample: true, left: null });
      }
      const out = await writeHandoff(chat, mode, target);
      const data = { handoff: out.text.trim(), truncated: out.truncated, by: out.by, added: out.added };
      if (!out.truncated) await setText(key, JSON.stringify(data), 7 * DAY).catch(() => {});
      return NextResponse.json({ ...data, sample: true, left: null });
    } catch (e) {
      console.error("Example handoff failed:", (e as Error).message);
      return NextResponse.json({ error: "The example couldn't be written right now. Try again in a minute." }, { status: 502 });
    }
  }

  let pass = null;
  try {
    pass = readPass(req.headers.get("x-pass"));
  } catch {
    pass = null; // PASS_SECRET not configured
  }

  // Local testing only: DEV_UNLIMITED=1 skips all limits. Ignored in production.
  if (process.env.NODE_ENV !== "production" && process.env.DEV_UNLIMITED === "1") {
    if (chat.length > PRO_CHAR_LIMIT) {
      return NextResponse.json({ error: "Over the maximum size even in dev mode." }, { status: 413 });
    }
    try {
      const out = await writeHandoff(chat, mode, target);
      return NextResponse.json({ handoff: out.text.trim(), truncated: out.truncated, by: out.by, added: out.added, left: null });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 502 });
    }
  }

  const user = readSession(req);
  // Not-signed-in browsers get a random ID cookie, so their 2 tries are counted per browser, not per network.
  const existingAnon = req.cookies.get(ANON_COOKIE)?.value;
  const anonId = existingAnon && /^[A-Za-z0-9_-]{16,64}$/.test(existingAnon) ? existingAnon : crypto.randomBytes(18).toString("base64url");
  const reply = (data: Record<string, unknown>, status = 200) => {
    const res = NextResponse.json(data, { status });
    if (!user && anonId !== existingAnon) res.cookies.set(ANON_COOKIE, anonId, cookieOpts(400 * DAY));
    return res;
  };
  const globalCap = async (refunds: [string, number][]) => {
    const all = await incr(`free:${day}`, DAY);
    refunds.push([`free:${day}`, DAY]);
    if (all > GLOBAL_FREE_DAILY_CAP) {
      await refund(refunds);
      return reply({ error: "So many people are using Context Carry today that free handoffs are paused until tomorrow." }, 429);
    }
    return null;
  };

  const day = new Date().toISOString().slice(0, 10);
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const isLong = chat.length > FREE_CHAR_LIMIT;

  if (isLong && !pass) {
    return reply(
      {
        error: `This chat is ${chat.length.toLocaleString("en-IN")} characters. Free handoffs cover up to ${FREE_CHAR_LIMIT.toLocaleString("en-IN")}. Paste only the most recent part${process.env.NEXT_PUBLIC_PAYMENTS_LIVE === "1" ? `, or go Pro for chats up to ${PRO_CHAR_LIMIT.toLocaleString("en-IN")}` : ""}.`,
        needsPro: true,
      },
      402
    );
  }
  if (chat.length > PRO_CHAR_LIMIT) {
    return reply(
      { error: `This chat is ${chat.length.toLocaleString("en-IN")} characters. The maximum is ${PRO_CHAR_LIMIT.toLocaleString("en-IN")}. Paste only the part that matters.` },
      413
    );
  }

  // Count usage BEFORE calling the model, and refund it if the call fails.
  const refunds: [string, number][] = [];
  let left: number | null = null;
  try {
    if (pass) {
      const period = currentPeriod(pass);
      const allowance = PLANS[pass.plan].runsPerPeriod;
      const used = await incr(period.key, period.ttlSeconds);
      refunds.push([period.key, period.ttlSeconds]);
      if (used > allowance) {
        await refund(refunds);
        const resets = new Date(period.resetsAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
        return reply(
          { error: `You've used this month's ${allowance} Pro handoffs. They reset on ${resets}.` },
          429
        );
      }
      left = allowance - used;
    } else if (user) {
      // Signed in (free): 3 a day per Google account, wherever they are.
      const mine = await incr(`user:${user.sub}:${day}`, DAY);
      refunds.push([`user:${user.sub}:${day}`, DAY]);
      if (mine > FREE_DAILY_RUNS) {
        await refund(refunds);
        return reply(
          { error: `You've used today's ${FREE_DAILY_RUNS} free handoffs. Come back tomorrow${process.env.NEXT_PUBLIC_PAYMENTS_LIVE === "1" ? ", or go Pro for 100 a month" : ""}.`, needsPro: true },
          429
        );
      }
      left = FREE_DAILY_RUNS - mine;
      const capHit = await globalCap(refunds);
      if (capHit) return capHit;
    } else {
      // Not signed in: 2 tries per browser, once ever. Then sign in with Google.
      if (!process.env.GOOGLE_CLIENT_ID && process.env.NODE_ENV === "production") {
        console.error("GOOGLE_CLIENT_ID not set: not-signed-in users get only their 2 tries and can't sign in");
      }
      const tries = await incr(`anon:${anonId}`, 400 * DAY);
      refunds.push([`anon:${anonId}`, 400 * DAY]);
      if (tries > ANON_FREE_TRIES) {
        await refund(refunds);
        return reply(
          { error: `You've used your ${ANON_FREE_TRIES} free tries. Sign in with Google to keep going: ${FREE_DAILY_RUNS} free handoffs every day.`, needsSignIn: true },
          401
        );
      }
      // A loose per-network guard, so incognito windows can't drain the shared free quota.
      const net = await incr(`anonip:${ip}:${day}`, DAY);
      refunds.push([`anonip:${ip}:${day}`, DAY]);
      if (net > ANON_IP_DAILY) {
        await refund(refunds);
        return reply(
          { error: `Lots of people on your network have tried Context Carry today. Sign in with Google to keep going: ${FREE_DAILY_RUNS} free handoffs every day.`, needsSignIn: true },
          401
        );
      }
      left = ANON_FREE_TRIES - tries;
      const capHit = await globalCap(refunds);
      if (capHit) return capHit;
    }
  } catch (e) {
    console.error("Counter store failed:", (e as Error).message);
    return reply({ error: "Something went wrong. Try again." }, 500);
  }

  try {
    const out = await writeHandoff(chat, mode, target);
    const handoff = out.text.trim();
    if (!handoff) throw new Error("The AI model returned an empty answer. Try again.");
    return reply({ handoff, truncated: out.truncated, by: process.env.NODE_ENV !== "production" ? out.by : undefined, left });
  } catch (e) {
    await refund(refunds);
    return reply({ error: (e as Error).message || "Something went wrong." }, 502);
  }
}

async function refund(keys: [string, number][]) {
  for (const [k, ttl] of keys) await incr(k, ttl, -1).catch(() => {});
}
