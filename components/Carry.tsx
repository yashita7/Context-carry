"use client";

import { useEffect, useMemo, useState } from "react";
import { redact } from "@/lib/redact";
import { cleanChat } from "@/lib/clean";
import { extractDetails, checkDetails } from "@/lib/details";
import { extractStatusTable, findStatusMismatches, fixStatusLine } from "@/lib/statuses";
import { SAMPLE_CHAT, detectSource } from "@/lib/sample";
import Redacted from "./Redacted";
import { PLANS, formatPrice, FREE_CHAR_LIMIT, PRO_CHAR_LIMIT, GEMINI_FREE_TIER, PAYMENTS_LIVE, type Currency } from "@/lib/config";
import { buyPlan, detectCurrency, loadPass, onPassChange, restorePurchase, type Pass } from "@/lib/checkout";
import { onAccountChange, refreshAccount, signIn, type Account } from "@/lib/account";
import Icon from "./Icon";

type Target = "claude" | "chatgpt" | "gemini";
type Mode = "continue" | "second-opinion";

// NEXT_PUBLIC_DEV_UNLIMITED=1 in .env.local lifts the free limit while testing locally.
const DEV = process.env.NEXT_PUBLIC_DEV_UNLIMITED === "1";
const PENDING_KEY = "cc_pending_chat";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  );
}
const FREE_LIMIT = DEV ? PRO_CHAR_LIMIT : FREE_CHAR_LIMIT;
const PRO_LIMIT = PRO_CHAR_LIMIT;
// Handoffs up to this length open already filled in. Longer ones are copied for you to paste.
// (Very long links get cut off by some sites, so we don't go higher.)
const PREFILL_MAX = 12_000;

const APPS: Record<Target, { name: string; url: (q: string) => string; prefill: boolean; home: string }> = {
  claude: { name: "Claude", url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`, prefill: true, home: "https://claude.ai/new" },
  chatgpt: { name: "ChatGPT", url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`, prefill: true, home: "https://chatgpt.com/" },
  // Gemini has no prefill link (tested: it opens an empty chat), so we copy and you paste.
  gemini: { name: "Gemini", url: () => "https://gemini.google.com/app", prefill: false, home: "https://gemini.google.com/app" },
};

export default function Carry() {
  const [chat, setChat] = useState("");
  const [mode, setMode] = useState<Mode>("continue");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsPro, setNeedsPro] = useState(false);
  const [handoff, setHandoff] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [sent, setSent] = useState<{ text: string; secrets: number; kinds: string[]; source: string | null } | null>(null);
  const [showSent, setShowSent] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [details, setDetails] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);
  const [paying, setPaying] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreId, setRestoreId] = useState("");
  const [restoreEmail, setRestoreEmail] = useState("");
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [currency, setCurrency] = useState<Currency>("USD");
  const [elapsed, setElapsed] = useState(0);
  const [tookSecs, setTookSecs] = useState<number | null>(null);
  const [writtenBy, setWrittenBy] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  // Account: who's signed in. After returning from Google, finish the handoff they started.
  useEffect(() => {
    const off = onAccountChange(setAccount);
    const params = new URLSearchParams(window.location.search);
    if (params.get("signin") === "failed") {
      setError("Google sign-in didn't finish. Try again.");
      setNeedsSignIn(true);
    }
    refreshAccount().then((a) => {
      if (!params.has("resume")) return;
      history.replaceState(null, "", window.location.pathname + "#tool");
      let pending: { chat: string; mode: Mode; question: string } | null = null;
      try {
        pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
        sessionStorage.removeItem(PENDING_KEY);
      } catch {
        pending = null;
      }
      if (!pending?.chat) return;
      setChat(pending.chat);
      setMode(pending.mode);
      setQuestion(pending.question || "");
      document.getElementById("tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (a.user) carry({ chat: pending.chat, mode: pending.mode });
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Keep what they pasted while they go to Google and back. */
  function signInAndResume() {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ chat, mode, question }));
    } catch {
      /* very large chats in private mode: they'll paste again */
    }
    signIn("/?resume=1");
  }

  useEffect(() => {
    setPass(loadPass());
    setCurrency(detectCurrency());
    const off = onPassChange((p) => {
      setPass(p);
      if (p) {
        setNeedsPro(false);
        setError(null);
      }
    });

    // The pricing section links to #restore to open the restore form here.
    const onHash = () => {
      // "Paste a chat" / "Try it free" buttons: start fresh with an empty box, ready to paste.
      if (window.location.hash === "#paste") {
        setChat("");
        setHandoff("");
        setError(null);
        setShowPreview(false);
        const box = document.getElementById("chat") as HTMLTextAreaElement | null;
        box?.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => box?.focus(), 350);
        history.replaceState(null, "", window.location.pathname);
        return;
      }
      if (window.location.hash === "#restore") {
        setRestoreOpen(true);
        document.getElementById("restore")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    };
    onHash();
    window.addEventListener("hashchange", onHash);

    // "Paste a chat" / "Try it free" buttons: jump to the box and select what's in it,
    // so pasting replaces the old text.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href="#tool"]');
      if (!a) return;
      setTimeout(() => {
        const box = document.getElementById("chat") as HTMLTextAreaElement | null;
        box?.focus({ preventScroll: true });
        box?.select();
      }, 450);
    };
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
      off();
    };
  }, []);

  // Live preview of what will be stripped, so users see it before anything is sent.
  const preview = useMemo(() => {
    if (!chat) return null;
    const c = cleanChat(chat);
    const r = redact(c.text);
    return { text: r.text, length: r.text.length, secrets: r.count, kinds: r.kinds };
  }, [chat]);

  const length = preview?.length ?? 0;
  const limit = pass ? PRO_LIMIT : FREE_LIMIT;
  const pct = Math.min(100, (length / limit) * 100);
  const over = length > limit;
  const ready = length >= 200;
  const step = handoff ? 3 : ready ? 2 : 1;

  const check = useMemo(() => (handoff ? checkDetails(details, handoff) : null), [handoff, details]);
  // The chat's own status table (e.g. "BROWSER SIGNUP: UNVERIFIED"), used to catch a handoff that calls something VERIFIED too early.
  const statusTable = useMemo(() => (preview ? extractStatusTable(preview.text) : []), [preview]);
  const statusIssues = useMemo(() => (handoff ? findStatusMismatches(statusTable, handoff) : []), [handoff, statusTable]);
  function fixStatuses() {
    setHandoff((h) => statusIssues.reduce((acc, m) => fixStatusLine(acc, m), h));
  }
  const shorter = useMemo(() => {
    if (!handoff || !sent) return null;
    const r = 1 - handoff.length / sent.text.length;
    return r > 0.05 ? Math.round(r * 100) : null;
  }, [handoff, sent]);

  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [loading]);

  function clearAll() {
    setChat("");
    setHandoff("");
    setError(null);
    setNeedsPro(false);
    setShowPreview(false);
    setSent(null);
    document.getElementById("chat")?.focus();
  }

  function updatePass(p: Pass | null) {
    setPass(p);
    if (p) {
      try {
        localStorage.setItem("cc_pro_v3", JSON.stringify(p));
      } catch {}
    }
  }

  function tryExample() {
    setChat(SAMPLE_CHAT);
    setHandoff("");
    setError(null);
    setShowPreview(true);
  }

  async function carry(override?: { chat: string; mode: Mode }) {
    const text = override?.chat ?? chat;
    const useMode = override?.mode ?? mode;
    setError(null);
    setNeedsPro(false);
    setNeedsSignIn(false);
    setHandoff("");
    setCopied(null);
    setTruncated(false);
    setShowSent(false);
    const c = cleanChat(text);
    const r = redact(c.text);
    setSent({ text: r.text, secrets: r.count, kinds: r.kinds, source: detectSource(text) });
    setDetails(extractDetails(r.text));
    setLoading(true);
    setTookSecs(null);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/handoff", {
        method: "POST",
        headers: { "content-type": "application/json", ...(pass ? { "x-pass": pass.token } : {}) },
        body: JSON.stringify({ chat: r.text, mode: useMode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Something went wrong. Try again.");
        setNeedsPro(!!data.needsPro);
        setNeedsSignIn(!!data.needsSignIn);
        return;
      }
      setHandoff(data.handoff);
      setTookSecs(Math.round((Date.now() - startedAt) / 1000));
      setWrittenBy(typeof data.by === "string" ? data.by : null);
      setTruncated(!!data.truncated);
      if (pass && typeof data.left === "number") updatePass({ ...pass, left: data.left });
      else refreshAccount();
      setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function copy(label: string) {
    try {
      await navigator.clipboard.writeText(handoff);
      setCopied(label);
      setTimeout(() => setCopied(null), 3500);
    } catch {
      setCopied("Couldn't copy automatically. Select the text and copy it.");
    }
  }

  /** The text that goes to the next AI: the handoff, plus the user's question if they typed one. */
  function finalText() {
    const q = question.trim();
    return q
      ? `${handoff.trimEnd()}\n\n## My question now\n${q}\n\n(Answer this question fully now, using the context above. It replaces the "Your first move" instruction.)`
      : handoff;
  }

  async function openIn(t: Target) {
    const app = APPS[t];
    const text = finalText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard blocked: the prefilled link still works when there's a question */
    }
    // Open the app with the handoff (and the optional question) already filled in.
    // It's also on the clipboard, in case the app ignores the link or the handoff is very long.
    const prefill = app.prefill && text.length <= PREFILL_MAX;
    setCopied(
      prefill
        ? `Opened ${app.name} with your handoff${question.trim() ? " and question" : ""}. If the box is empty, press Cmd/Ctrl + V.`
        : app.prefill
          ? `This handoff is long, so it's copied. In ${app.name}, click the message box, press Cmd/Ctrl + V, then Enter.`
          : `Copied! ${app.name} can't be filled in automatically. In the ${app.name} tab, click the message box, press Cmd/Ctrl + V, then Enter.`
    );
    setTimeout(() => setCopied(null), 15000);
    window.open(prefill ? app.url(text) : app.home, "_blank", "noopener");
  }

  function addMissing() {
    if (!check?.missing.length) return;
    setHandoff((h) => `${h.trimEnd()}\n\n## Also mentioned in the chat\n${check.missing.map((m) => `- ${m}`).join("\n")}\n`);
  }

  async function goPro() {
    setPaying(true);
    try {
      await buyPlan("monthly", currency);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPaying(false);
    }
  }

  async function restore() {
    setRestoreMsg(null);
    try {
      const p = await restorePurchase(restoreId.trim(), restoreEmail.trim());
      setRestoreMsg(`Restored. You're on Pro with ${p.left} handoffs left this month.`);
    } catch (e) {
      setRestoreMsg((e as Error).message);
    }
  }

  const steps = ["Paste your chat", "Write the handoff", "Open it in any AI"];

  return (
    <div className="carry" id="tool">
      <ol className="stepper" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s} className={i + 1 < step ? "done" : i + 1 === step ? "now" : ""}>
            <span className="step-n">{i + 1 < step ? <Icon name="check" size={14} /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <div className="tool">
        <div className="tool-head">
          <label htmlFor="chat" className="tool-title">Paste your conversation</label>
          <div className="tool-head-right">
            {pass ? (
              <span className="pill pill-green" title={`Resets ${new Date(pass.resetsAt).toLocaleDateString()}`}>
                Pro · {pass.left} left this month
              </span>
            ) : (
              <span className="pill">
                {DEV
                  ? "Dev mode · no limits"
                  : account?.user
                    ? `Free · ${account.freeLeft ?? 3} left today`
                    : account && typeof account.triesLeft === "number"
                      ? account.triesLeft > 0
                        ? `${account.triesLeft} free ${account.triesLeft === 1 ? "try" : "tries"} left`
                        : "Sign in to keep going"
                      : "Free to try"}
              </span>
            )}
            {chat && (
              <button className="ghost-btn" onClick={clearAll}>Clear</button>
            )}
            <button className="ghost-btn" onClick={tryExample}>
              <Icon name="sparkle" size={16} /> Try an example
            </button>
          </div>
        </div>

        <div className={`drop ${chat ? "filled" : ""}`}>
          <textarea
            id="chat"
            className="chat"
            value={chat}
            onChange={(e) => setChat(e.target.value)}
            placeholder={"Open your chat in ChatGPT, Claude or Gemini.\nPress Ctrl/Cmd + A to select everything, Ctrl/Cmd + C to copy, then paste it here."}
            spellCheck={false}
          />
        </div>

        <div className="meter" aria-hidden>
          <div className={over ? "over" : ""} style={{ width: `${pct}%` }} />
        </div>
        <div className="meta-row">
          <span>
            {length.toLocaleString("en-IN")} / {limit.toLocaleString("en-IN")} characters {pass ? "" : "free"}
          </span>
          <span className="meta-right">
            {preview && preview.secrets > 0 && (
              <span className="pill pill-green">
                <Icon name="lock" size={14} /> {preview.secrets} secret{preview.secrets > 1 ? "s" : ""} will be removed
              </span>
            )}
            {preview && preview.length > 0 && (
              <button className="text-btn" onClick={() => setShowPreview((v) => !v)} aria-expanded={showPreview}>
                <Icon name="eye" size={15} /> {showPreview ? "Hide" : "Preview"} what gets sent
              </button>
            )}
          </span>
        </div>
        {showPreview && preview && <pre className="preview"><Redacted text={preview.text} /></pre>}
        {over && !pass && (
          <p className="inline-warn">
            This chat is longer than the free limit of {FREE_LIMIT.toLocaleString("en-IN")} characters. Paste just the
            most recent part{PAYMENTS_LIVE ? <>, or go Pro for chats up to {PRO_LIMIT.toLocaleString("en-IN")} characters</> : null}.
          </p>
        )}

        <div className="choose single">
          <h3 className="choose-title">What should the next AI do?</h3>
          <div className="mode-cards two-up" role="radiogroup" aria-label="What should the next AI do?">
            <button role="radio" aria-checked={mode === "continue"} className="mode-card" onClick={() => setMode("continue")}>
              <span className="mode-icon tone-violet"><Icon name="arrow" /></span>
              <span>
                <strong>Continue the work</strong>
                <span>Picks up exactly where you stopped</span>
              </span>
            </button>
            <button role="radio" aria-checked={mode === "second-opinion"} className="mode-card" onClick={() => setMode("second-opinion")}>
              <span className="mode-icon tone-mint"><Icon name="eye" /></span>
              <span>
                <strong>Get a second opinion</strong>
                <span>Reviews the approach with fresh eyes</span>
              </span>
            </button>
          </div>
        </div>

        <button className="cta" onClick={() => carry()} disabled={loading || !ready}>
          {loading ? (
            <><span className="spinner" aria-hidden /> Writing your handoff… {elapsed}s</>
          ) : (
            <>Write the handoff</>
          )}
        </button>
        {GEMINI_FREE_TIER && !loading && (
          <p className="hint notice">
            <Icon name="lock" size={13} /> Handoffs are written by Groq or Google Gemini. On Gemini&apos;s free tier Google may use what&apos;s sent to improve its products, so secrets are removed first. Don&apos;t paste anything private. <a href="/privacy">Privacy</a>
          </p>
        )}
        {loading && length > 9_000 && (
          <p className="hint">Long chats take longer, sometimes a minute or two. Keep this tab open.</p>
        )}
        {chat.trim().length > 0 && !ready && (
          <p className="hint">That&apos;s too short to need a handoff. Paste the whole conversation.</p>
        )}

        {error && (
          <div className={`alert${needsSignIn ? " alert-signin" : ""}`} role="alert">
            <p>{error}</p>
            {needsSignIn && (
              <div className="alert-actions">
                <button className="google-btn" onClick={signInAndResume}>
                  <GoogleMark /> Continue with Google
                </button>
                <span className="alert-note">Your chat stays here. The handoff starts as soon as you&apos;re back.</span>
              </div>
            )}
            {needsPro && !PAYMENTS_LIVE && (
              <p className="alert-note">Pro, for long chats and no daily limit, opens in a few days.</p>
            )}
            {needsPro && PAYMENTS_LIVE && (
              <div className="alert-actions">
                <button className="cta cta-sm" onClick={goPro} disabled={paying}>
                  {paying ? "Opening payment…" : `Go Pro for ${formatPrice(PLANS.monthly.price[currency], currency)} / 30 days`}
                </button>
                <a className="text-btn" href="#pricing">See all plans</a>
                <button className="text-btn" onClick={() => setRestoreOpen(true)}>I already paid</button>
              </div>
            )}
          </div>
        )}

        {restoreOpen && (
          <div className="restore" id="restore">
            <div>
              <strong>Restore a purchase</strong>
              <p>
                Paid on another device or cleared your browser? Enter the payment ID from Razorpay&apos;s email
                receipt (starts with <code>pay_</code>) and the email you paid with.
              </p>
            </div>
            <div className="restore-form">
              <input aria-label="Payment ID" placeholder="pay_…" value={restoreId} onChange={(e) => setRestoreId(e.target.value)} />
              <input aria-label="Email" placeholder="Email you paid with" type="email" value={restoreEmail} onChange={(e) => setRestoreEmail(e.target.value)} />
              <button className="cta cta-sm" onClick={restore} disabled={!restoreId || !restoreEmail}>Restore</button>
            </div>
            {restoreMsg && <p className="restore-msg">{restoreMsg}</p>}
          </div>
        )}
      </div>

      {handoff && sent && (
        <div className="result" id="result">
          <div className="result-head">
            <div>
              <p className="result-kicker">Your handoff is ready</p>
              <p className="route">
                {sent.source ? `Your ${sent.source} chat, packed` : "Your chat, packed"}
              </p>
            </div>
            <div className="stat-row">
              {tookSecs !== null && <span className="stat"><strong>{tookSecs}s</strong> to write</span>}
              {writtenBy && <span className="stat" title="Only shown while testing locally">by <strong>{writtenBy}</strong></span>}
              {shorter !== null && <span className="stat tone-violet"><strong>{shorter}%</strong> shorter</span>}
              <span className={`stat ${sent.secrets ? "tone-mint" : ""}`}>
                <strong>{sent.secrets}</strong> secret{sent.secrets === 1 ? "" : "s"} removed
              </span>
              {check && details.length > 0 && (
                <span className={`stat ${check.missing.length ? "tone-yellow" : "tone-mint"}`}>
                  <strong>{check.kept.length}/{details.length}</strong> key details kept
                </span>
              )}
            </div>
          </div>

          {truncated && (
            <p className="alert alert-inset">The handoff reached the length limit and may be cut off. Check the last section.</p>
          )}
          {statusIssues.length > 0 && (
            <div className="missing status-warn">
              <p>The handoff calls {statusIssues.length === 1 ? "this" : "these"} VERIFIED, but your chat&apos;s latest status is weaker:</p>
              <ul>
                {statusIssues.map((m) => (
                  <li key={m.line}><code>{m.line.replace(/^[-*\s]+/, "").replace(/\*\*/g, "").slice(0, 70)}</code> → chat says <strong>{m.chatStatus}</strong> ({m.name})</li>
                ))}
              </ul>
              <button className="text-btn" onClick={fixStatuses}><Icon name="edit" size={15} /> Use the chat&apos;s status</button>
            </div>
          )}
          {check && check.missing.length > 0 && (
            <div className="missing">
              <p>These came up in the chat but aren&apos;t in the handoff. Add them only if they still matter.</p>
              <div className="chips">
                {check.missing.slice(0, 12).map((m) => <code key={m}>{m}</code>)}
                {check.missing.length > 12 && <span>+{check.missing.length - 12} more</span>}
              </div>
              <button className="text-btn" onClick={addMissing}><Icon name="plus" size={15} /> Add them to the handoff</button>
            </div>
          )}

          <label className="handoff-label" htmlFor="handoff"><Icon name="edit" size={15} /> You can edit this before sending</label>
          <textarea id="handoff" className="handoff" value={handoff} onChange={(e) => setHandoff(e.target.value)} spellCheck={false} />

          <div className="ask-next">
            <label htmlFor="question" className="open-in-title">What do you want to ask the next AI? <span className="muted-inline">(optional)</span></label>
            <textarea
              id="question"
              className="question"
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. What's my current blocker and what should I do next?"
            />
          </div>

          <div className="open-in">
            <p className="open-in-title">Open it in</p>
            <div className="open-in-buttons">
              {(Object.keys(APPS) as Target[]).map((t) => (
                <button key={t} className={`open-btn app-${t}`} onClick={() => openIn(t)}>
                  <span className="app-dot" /> {APPS[t].name}
                  <span className="open-sub">
                    {APPS[t].prefill && finalText().length <= PREFILL_MAX
                      ? question.trim() ? "opens and asks your question" : "opens with it filled in"
                      : "copied, then press Cmd+V"}
                  </span>
                </button>
              ))}
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(finalText());
                    setCopied("Copied to your clipboard");
                  } catch {
                    setCopied("Couldn't copy automatically. Select the text and copy it.");
                  }
                  setTimeout(() => setCopied(null), 4000);
                }}
              >
                Copy
              </button>
            </div>
          </div>
          {copied && (
            <p className="copied-banner" role="status" aria-live="polite">
              <Icon name="check" size={18} /> {copied}
            </p>
          )}
          <p className="result-foot">
            <button className="text-btn" onClick={() => setShowSent((s) => !s)} aria-expanded={showSent}>
              <Icon name="eye" size={15} /> {showSent ? "Hide" : "See"} exactly what was sent
            </button>
          </p>
          {showSent && <pre className="preview inset"><Redacted text={sent.text} /></pre>}
        </div>
      )}
    </div>
  );
}
