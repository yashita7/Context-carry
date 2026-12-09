import { NextRequest, NextResponse } from "next/server";
import { ANON_COOKIE, readSession } from "@/lib/session";
import { get } from "@/lib/store";
import { ANON_FREE_TRIES, FREE_DAILY_RUNS } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Who is this, and how many free handoffs do they have left?
export async function GET(req: NextRequest) {
  const user = readSession(req);
  const signInReady = !!process.env.GOOGLE_CLIENT_ID;
  try {
    if (user) {
      const used = await get(`user:${user.sub}:${new Date().toISOString().slice(0, 10)}`);
      return NextResponse.json({ user: { email: user.email, name: user.name }, freeLeft: Math.max(0, FREE_DAILY_RUNS - used), signInReady });
    }
    const anon = req.cookies.get(ANON_COOKIE)?.value;
    const used = anon ? await get(`anon:${anon}`) : 0;
    return NextResponse.json({ user: null, triesLeft: Math.max(0, ANON_FREE_TRIES - used), signInReady });
  } catch (e) {
    // The page then shows "Free to try" instead of a count. The log says why.
    console.error("Account check failed:", (e as Error).message);
    return NextResponse.json({ user: user ? { email: user.email, name: user.name } : null, signInReady });
  }
}
