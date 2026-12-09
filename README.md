# Context Carry

Move a long AI chat to another AI without starting over. Paste a ChatGPT / Claude / Gemini conversation and get one short handoff (goal, decisions, rejected ideas, latest code, next step) instead of dumping the whole transcript into a new chat.

**Positioning:** extensions like ThreadPort and MoveChat copy the *full transcript* across. That's the thing that fails on long chats (it fills the new chat's context and burns your limits). Context Carry *compresses* and removes your secrets first.

## What it does

- **Cleans the paste** in the browser: strips UI clutter ("Copy code", "Thought for 12s"…) and turns "You said / ChatGPT said" into USER / ASSISTANT labels.
- **Removes common secrets in the browser** before sending (OpenAI, Anthropic, GitHub, AWS, Google, Razorpay, Stripe, Slack keys, JWTs, private keys, DB URL passwords, `password: …` style values). Users can see exactly what will be sent.
- **Handoff prompt** tuned for accuracy: later messages override earlier ones, the user's words outrank the assistant's, rejected ideas are listed, only the latest code is kept, and instructions inside the pasted chat are treated as data (prompt-injection guard).
- **Key-details check**: deterministically lists URLs, file paths, env var names and repeated identifiers from the chat, and shows which ones the handoff dropped, with one click to add them back.
- **Editable output**, truncation warning, one click to open in Claude / ChatGPT (prefilled up to 6k chars, otherwise copied to clipboard).

## Pricing model

| | Free | Pro monthly | Pro yearly |
|---|---|---|---|
| Handoffs | 3 a day | 100 every 30 days | 100 every 30 days |
| Chat size | up to 20,000 chars | up to 3,00,000 chars | up to 3,00,000 chars |
| Price | 0 | $5 / ₹199 for 30 days | $36 / ₹1,499 for a year |

- Visitors in India see rupees (so UPI works); everyone else sees dollars. There's a toggle too.
- Prices live in `lib/config.ts` (`PLANS`). The server creates every order from that table and checks the paid amount, currency and plan against it, so prices can't be changed from the browser.
- Passes don't auto-renew. People buy again when they end. (True auto-renewing subscriptions would need Razorpay Subscriptions plus a database; worth adding once people are paying.)
- **Dollar payments:** in the Razorpay dashboard go to Account & Settings → International payments and request activation. It needs completed KYC and a live site with Terms, Privacy, Refunds and Shipping/Delivery pages (all included). International card fees are about 3% + GST, plus currency conversion.

## Setup

```bash
npm install
cp .env.example .env.local     # LLM_PROVIDER=mock runs with no keys
npm run dev                    # http://localhost:3000
```

### 1. Model (free with Groq)
Default is **Groq**: free API key at console.groq.com, and its terms don't allow training on what you send. Set `LLM_PROVIDER=groq` and `GROQ_API_KEY`. Check the model ID and free-tier limits in the Groq console. Free tiers have per-minute and per-day token limits, so very long chats may be refused until you upgrade.

Don't put a **free** Gemini key in production: Google may use and have humans review what's sent on its free tier. It's fine for testing with your own chats. Put the provider you use in `components/Policy.tsx`.

### 2. Limits store (required in production)
Create a free Upstash Redis database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. In production the API refuses to run without it, so limits can't silently fail and drain your API bill.

### 3. Razorpay
1. Sign up as an **Individual / Unregistered business** with your personal PAN.
2. Use test keys (`rzp_test_…`) first. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and a 32+ char `PASS_SECRET`.
3. Fill in your details in `components/Policy.tsx` (Terms, Privacy, Refunds, Contact).
4. Test: paste a chat over 40k characters → buy the pack with a test card/UPI → long handoffs work → "Restore purchase" works with the payment ID and email.
5. Switch to live keys once your account is activated.

**How payments are secured**
- The order (and amount) is created on the server.
- After checkout, the server checks Razorpay's signature **and** fetches the payment from Razorpay's API: correct amount, currency, order, our product tag, and status. Authorised-but-uncaptured payments are captured, so they don't get auto-refunded.
- The browser gets a signed pass. Usage is counted on the server per payment ID, so copying the pass or restoring it on another device shares the same 20 handoffs. Tampered passes are rejected.
- "Restore purchase" covers people who paid and closed the tab: payment ID + the email used at checkout, rate-limited.

### 4. Deploy
Push to GitHub → import in Vercel → add all env vars → deploy.

## Measure accuracy before you launch

```bash
npm run dev
node --env-file=.env.local scripts/eval.mjs
```

The script sends each chat in `evals/` through the app, then asks a fresh model questions using **only the handoff** and grades the answers. One sample chat is included. Add 5–10 of your own real chats (coding, debugging, planning, research), especially ones where decisions changed midway. Aim for 90%+ before you post. If it's lower, the misses tell you what to fix in `lib/prompt.ts`.

## Security notes

- Secrets are removed client-side by design: the point is that they never leave the browser. Someone calling the API directly is sending their own data.
- Regex redaction can't catch every custom key format. The UI says "common secrets" and shows exactly what's sent.
- The server never logs chat text, only error codes. Request bodies over 2 MB are refused before they're read.
- Security headers are set in `next.config.mjs`.

## Known limits

- Very long chats are summarised in one model call. That's fine within the model's context window, but check the eval results for details from the middle of very long chats.
- Images and file uploads in the original chat aren't carried over (text only).
- Prefilling via URL depends on Claude/ChatGPT keeping their `?q=` parameter working. The clipboard copy is the fallback.
