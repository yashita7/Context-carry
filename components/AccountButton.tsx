"use client";
import { useEffect, useState } from "react";
import { onAccountChange, refreshAccount, signIn, signOut, type Account } from "@/lib/account";

/** "Sign in" in the top bar, or the signed-in person's initial with a sign-out option. */
export default function AccountButton() {
  const [acct, setAcct] = useState<Account | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const off = onAccountChange(setAcct);
    refreshAccount();
    return off;
  }, []);

  if (!acct || !acct.signInReady) return null;
  if (!acct.user) {
    return (
      <button type="button" className="account-btn" onClick={() => signIn("/")}>
        Sign in
      </button>
    );
  }
  const initial = (acct.user.name || acct.user.email).trim().charAt(0).toUpperCase();
  return (
    <div className="account">
      <button type="button" className="account-avatar" aria-label={`Signed in as ${acct.user.email}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {initial}
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <p>{acct.user.email}</p>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); signOut(); }}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
