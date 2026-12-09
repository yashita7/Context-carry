import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { STATE_COOKIE, cookieOpts, safeReturn, seal } from "@/lib/session";

export const runtime = "nodejs";

// Step 1 of "Sign in with Google": send the user to Google's sign-in page.
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "Google sign-in isn't set up yet." }, { status: 503 });

  const state = crypto.randomBytes(16).toString("base64url");
  const back = safeReturn(req.nextUrl.searchParams.get("return"));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${req.nextUrl.origin}/api/auth/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const authUrl = process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
  let sealed: string;
  try {
    sealed = seal("oauth", { state, back });
  } catch (e) {
    // Usually PASS_SECRET is missing or too short in the environment.
    console.error("Google sign-in can't start:", (e as Error).message);
    return NextResponse.redirect(new URL("/?signin=failed#tool", req.nextUrl.origin));
  }
  const res = NextResponse.redirect(`${authUrl}?${params}`);
  // Remember the state (to block forged callbacks) and where to come back to, for 10 minutes.
  res.cookies.set(STATE_COOKIE, sealed, cookieOpts(600));
  return res;
}
