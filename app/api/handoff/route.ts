import { NextRequest, NextResponse } from "next/server";
import type { Mode, Target } from "@/lib/prompt";
import { writeHandoff } from "@/lib/handoff";
import { redact } from "@/lib/redact";
import { cleanChat } from "@/lib/clean";
import { readPass, currentPeriod } from "@/lib/pass";
import { incr, storeConfigured } from "@/lib/store";
import {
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

  const day = new Date().toISOString().slice(0, 10);
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const isLong = chat.length > FREE_CHAR_LIMIT;

  if (isLong && !pass) {
    return NextResponse.json(
      {
        error: `This chat is ${chat.length.toLocaleString("en-IN")} characters. Free handoffs cover up to ${FREE_CHAR_LIMIT.toLocaleString("en-IN")}. Paste only the most recent part${process.env.NEXT_PUBLIC_PAYMENTS_LIVE === "1" ? `, or go Pro for chats up to ${PRO_CHAR_LIMIT.toLocaleString("en-IN")}` : ""}.`,
        needsPro: true,
      },
      { status: 402 }
    );
  }
  if (chat.length > PRO_CHAR_LIMIT) {
    return NextResponse.json(
      { error: `This chat is ${chat.length.toLocaleString("en-IN")} characters. The maximum is ${PRO_CHAR_LIMIT.toLocaleString("en-IN")}. Paste only the part that matters.` },
      { status: 413 }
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
        return NextResponse.json(
          { error: `You've used this month's ${allowance} Pro handoffs. They reset on ${resets}.` },
          { status: 429 }
        );
      }
      left = allowance - used;
    } else {
      const mine = await incr(`ip:${ip}:${day}`, DAY);
      refunds.push([`ip:${ip}:${day}`, DAY]);
      if (mine > FREE_DAILY_RUNS) {
        await refund(refunds);
        return NextResponse.json(
          { error: `You've used today's ${FREE_DAILY_RUNS} free handoffs. Go Pro for 100 a month, or come back tomorrow.`, needsPro: true },
          { status: 429 }
        );
      }
      const all = await incr(`free:${day}`, DAY);
      refunds.push([`free:${day}`, DAY]);
      if (all > GLOBAL_FREE_DAILY_CAP) {
        await refund(refunds);
        return NextResponse.json(
          { error: "So many people are using Context Carry today that free handoffs are paused until tomorrow. Pro still works.", needsPro: true },
          { status: 429 }
        );
      }
    }
  } catch (e) {
    console.error("Counter store failed", (e as Error).message);
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }

  try {
    const out = await writeHandoff(chat, mode, target);
    const handoff = out.text.trim();
    if (!handoff) throw new Error("The AI model returned an empty answer. Try again.");
    return NextResponse.json({ handoff, truncated: out.truncated, by: process.env.NODE_ENV !== "production" ? out.by : undefined, left });
  } catch (e) {
    await refund(refunds);
    return NextResponse.json({ error: (e as Error).message || "Something went wrong." }, { status: 502 });
  }
}

async function refund(keys: [string, number][]) {
  for (const [k, ttl] of keys) await incr(k, ttl, -1).catch(() => {});
}
