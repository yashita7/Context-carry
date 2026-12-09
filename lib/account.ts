"use client";
// Who's signed in, shared between the top bar and the tool.

export type Account = {
  user: { email: string; name: string } | null;
  triesLeft?: number; // not signed in: free tries left on this browser
  freeLeft?: number; // signed in: free handoffs left today
  signInReady: boolean;
};

const EVENT = "cc:account";
let current: Account | null = null;

export async function refreshAccount(): Promise<Account> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    current = (await res.json()) as Account;
  } catch {
    current = { user: null, signInReady: false };
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: current }));
  return current;
}

export function onAccountChange(fn: (a: Account) => void) {
  const h = (e: Event) => fn((e as CustomEvent<Account>).detail);
  window.addEventListener(EVENT, h);
  if (current) fn(current);
  return () => window.removeEventListener(EVENT, h);
}

/** Sends the user to Google, then back to `back` on this site. */
export function signIn(back = "/") {
  window.location.href = `/api/auth/google?return=${encodeURIComponent(back)}`;
}

export async function signOut() {
  await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
  await refreshAccount();
}
