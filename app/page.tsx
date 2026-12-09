import { GEMINI_FREE_TIER, PAYMENTS_LIVE } from "@/lib/config";
import ThemeToggle from "@/components/ThemeToggle";
import AccountButton from "@/components/AccountButton";
import Carry from "@/components/Carry";
import HeroDemo from "@/components/HeroDemo";
import Icon from "@/components/Icon";
import Logo from "@/components/Logo";
import Pricing from "@/components/Pricing";
import Link from "next/link";

const FEATURES = [
  { icon: "lock", tone: "tone-mint", title: "Your keys stay with you", body: "API keys, tokens and passwords are removed in your browser before anything is sent. You can preview exactly what leaves." },
  { icon: "code", tone: "tone-violet", title: "Only the latest code", body: "If you rewrote something five times, the next AI gets the final version, not every draft." },
  { icon: "ban", tone: "tone-coral", title: "What you ruled out", body: "Ideas you rejected are listed with the reason, so the new AI doesn't suggest them again." },
  { icon: "flag", tone: "tone-sky", title: "The exact next step", body: "The handoff ends with what you were about to do, so the new chat starts moving straight away." },
  { icon: "check", tone: "tone-yellow", title: "Nothing important dropped", body: "We list the file names, links and settings from your chat and show any that didn't make it in." },
  { icon: "edit", tone: "tone-ink", title: "You stay in control", body: "Edit the handoff before sending, or switch to second-opinion mode to get a fresh review." },
];

const FAQ = [
  {
    q: "When would I use this?",
    a: "When a chat hits its length or usage limit, when you want another AI's opinion on the same work, or when one AI is stuck and you want to switch without explaining everything again.",
  },
  {
    q: "Can't I just ask the AI to summarise the chat?",
    a: "You can try. But once you've hit a limit you often can't send another message, AI summaries tend to keep old drafts and forget what you ruled out, and your keys are already in the text.",
  },
  {
    q: "What do I get with Pro?",
    a: (PAYMENTS_LIVE ? "" : "Pro opens in a few days. ") + "Pro is ₹199 in India ($5 elsewhere) for 30 days: 100 handoffs, chats up to 3,00,000 characters, and no daily limit. Yearly is one payment for 12 months and works out cheaper. Neither renews automatically, so you're never charged by surprise. If it didn't work for you, you get a full refund within 7 days.",
  },
  {
    q: "What does the free plan include?",
    a: "Your first 2 handoffs need no sign-up. After that, sign in with Google for 3 free handoffs every day, for chats up to 20,000 characters (a short-to-medium chat). No card needed. If your chat is longer, paste only the most recent part.",
  },
  {
    q: "Do you store my chats?",
    a: GEMINI_FREE_TIER
      ? "No. Common secrets are removed in your browser. The rest goes to Groq or Google Gemini only to write the handoff, and we don't save either one. On Gemini's free tier Google may use what's sent to improve its products, so don't paste anything private."
      : "No. Common secrets are removed in your browser. The rest goes to our AI model provider only to write the handoff, and we don't save either one.",
  },
  {
    q: "Will it catch every secret?",
    a: "No tool can promise that. It catches common formats: OpenAI, Anthropic, GitHub, AWS, Google, Razorpay, Stripe and Slack keys, JWTs, private keys, database passwords and lines like “password: …”. Use “Preview what gets sent” before carrying anything sensitive.",
  },
];

export default function Home() {
  return (
    <>
      <div className="hero-wrap">
        <div className="glow" aria-hidden />
        <header className="nav">
          <Logo />
          <nav className="nav-links">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <ThemeToggle />
            <AccountButton />
            <a href="#paste" className="nav-cta">Try it free</a>
          </nav>
        </header>

        <section className="hero">
          <div className="hero-copy">
            <p className="kicker"><span className="kicker-dot" /> Try it free, no sign-up</p>
            <h1>Hit a limit? Move your chat to another AI without starting over.</h1>
            <p className="sub">
              Paste a long ChatGPT, Claude or Gemini conversation. Get one short handoff with your goal, decisions,
              latest code and next step, with your API keys removed first.
            </p>
            <div className="hero-actions">
              <a href="#paste" className="cta cta-link">Paste a chat</a>
              <a href="#how" className="secondary cta-link">See how it works</a>
            </div>
            <ul className="works-with" aria-label="Works with">
              <li><span className="app-dot claude" /> Claude</li>
              <li><span className="app-dot chatgpt" /> ChatGPT</li>
              <li><span className="app-dot gemini" /> Gemini</li>
            </ul>
          </div>
          <HeroDemo />
        </section>
      </div>

      <main>
        <Carry />

        <section className="section" id="how">
          <h2>Three steps, under a minute</h2>
          <div className="how">
            <div className="how-card">
              <span className="how-icon tone-sky"><Icon name="paste" /></span>
              <h3>Paste</h3>
              <p>Select everything in your chat and paste it here. Secrets are removed on your device.</p>
            </div>
            <div className="how-card">
              <span className="how-icon tone-violet"><Icon name="sparkle" /></span>
              <h3>Pack</h3>
              <p>We turn it into a short handoff: goal, decisions, latest code, open questions, next step.</p>
            </div>
            <div className="how-card">
              <span className="how-icon tone-mint"><Icon name="send" /></span>
              <h3>Continue</h3>
              <p>One click opens Claude or ChatGPT with it filled in. The new chat carries on where you stopped.</p>
            </div>
          </div>
        </section>

        <section className="section" id="features">
          <h2>What makes a good handoff</h2>
          <div className="features">
            {FEATURES.map((f) => (
              <div className="feature" key={f.title}>
                <span className={`feature-icon ${f.tone}`}><Icon name={f.icon} /></span>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>Why not paste the whole chat into the new AI?</h2>
          <div className="versus">
            <div className="versus-card bad">
              <h3>Whole transcript</h3>
              <ul>
                <li><Icon name="ban" size={18} /> Fills up the new chat, so you hit the limit again sooner</li>
                <li><Icon name="ban" size={18} /> Old drafts and rejected ideas mixed in with final ones</li>
                <li><Icon name="ban" size={18} /> Every version of your code</li>
                <li><Icon name="ban" size={18} /> Your API keys and passwords go along with it</li>
              </ul>
            </div>
            <div className="versus-card good">
              <h3>Context Carry handoff</h3>
              <ul>
                <li><Icon name="check" size={18} /> Usually a small fraction of the size</li>
                <li><Icon name="check" size={18} /> Final decisions, with ruled-out ideas listed separately</li>
                <li><Icon name="check" size={18} /> Only the latest version of your code</li>
                <li><Icon name="check" size={18} /> Common secrets removed before anything is sent</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <h2>Try it free. Go Pro when you use it every week.</h2>
          <p className="section-sub">Try 2 handoffs without signing in, then get 3 a day free with Google. Pro is for long chats and daily use.</p>
          <Pricing />
        </section>

        <section className="section faq" id="faq">
          <div className="faq-wrap">
            <div className="faq-intro">
              <h2>Questions</h2>
              <p>Everything you might want to know before pasting your first chat.</p>
              <div className="faq-contact">
                <span className="feature-icon tone-violet"><Icon name="send" /></span>
                <span>
                  Still have a question? Email
                  <a href="mailto:yashitagogia7@gmail.com">yashitagogia7@gmail.com</a>
                </span>
              </div>
            </div>
            <div className="faq-list">
              {FAQ.map((f, i) => (
                <details key={f.q} open={i === 0}>
                  <summary>
                    {f.q}
                    <Icon name="chevron" size={20} />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="closing">
          <div className="closing-glow" aria-hidden />
          <h2>Next time you hit a limit, don&apos;t start over.</h2>
          <p>Paste the chat, get the handoff, keep going.</p>
          <div className="closing-actions"><a href="#paste" className="cta cta-link cta-light">Try it free</a><a href="#pricing" className="cta-link closing-link">See Pro plans</a></div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Logo />
            <p>Carry your context from one AI chat to the next.</p>
          </div>
          <div className="footer-cols">
            <div>
              <h4>Product</h4>
              <a href="#tool">Try it</a>
              <a href="#features">Features</a>
              <a href="#pricing">Pricing</a>
              <a href="#faq">FAQ</a>
            </div>
            <div>
              <h4>Legal</h4>
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/refunds">Refunds</Link>
              <Link href="/shipping">Delivery</Link>
              <Link href="/contact">Contact</Link>
            </div>
          </div>
        </div>
        <p className="footer-bottom">© {new Date().getFullYear()} Context Carry. Made in Delhi.</p>
      </footer>
    </>
  );
}
