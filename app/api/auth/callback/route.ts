import { NextRequest, NextResponse } from "next/server";
import { STATE_COOKIE, safeReturn, unseal, writeSession } from "@/lib/session";

export const runtime = "nodejs";

// Step 2 of "Sign in with Google": Google sends the user back here with a one-time code.
export async function GET(req: NextRequest) {
  const fail = (why: string) => {
    console.error("Google sign-in failed:", why);
    const res = NextResponse.redirect(`${req.nextUrl.origin}/?signin=failed#tool`);
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = unseal<{ state: string; back: string }>("oauth", req.cookies.get(STATE_COOKIE)?.value);
  if (req.nextUrl.searchParams.get("error")) return fail(`Google said: ${req.nextUrl.searchParams.get("error")}`);
  if (!code || !state || !saved || saved.state !== state) return fail("state mismatch or missing code");

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not set");

  try {
    const tokenRes = await fetch(process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${req.nextUrl.origin}/api/auth/callback`,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });
    if (!tokenRes.ok) return fail(`token exchange ${tokenRes.status}`);
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return fail("no access token");

    const infoRes = await fetch(process.env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${access_token}` },
      cache: "no-store",
    });
    if (!infoRes.ok) return fail(`userinfo ${infoRes.status}`);
    const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    if (!info.sub || !info.email || info.email_verified === false) return fail("no verified email");

    const res = NextResponse.redirect(`${req.nextUrl.origin}${safeReturn(saved.back)}`);
    res.cookies.delete(STATE_COOKIE);
    writeSession(res, { sub: info.sub, email: info.email, name: info.name || info.email.split("@")[0] });
    return res;
  } catch (e) {
    return fail((e as Error).message);
  }
}
