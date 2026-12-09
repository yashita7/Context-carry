# How to test Context Carry on your laptop

You need Node.js 20 or newer. Check with `node -v`. If you don't have it, install the LTS version from nodejs.org.

## Step 1 · Run it with no keys (2 minutes)

```bash
cd context-carry
npm install
cp .env.example .env.local
```

Open `.env.local` and change the first setting to:

```
LLM_PROVIDER=mock
```

Then:

```bash
npm run dev
```

Open http://localhost:3000. The handoff text will be fake ("Mock mode") but everything else is real. Check:

- [ ] Paste a chat that has a fake key in it, like `my key is sk-proj-abcdefghijklmnopqrstuvwx123`. The counter says "1 secret will be removed".
- [ ] Click **Check what will be sent**. The key shows as a black bar.
- [ ] Click **Write the handoff**. The result shows "1 secret removed".
- [ ] Edit the handoff text, click **Copy**, paste it somewhere. Your edit is there.
- [ ] Click **Open in Claude**. Claude opens with the text in the box (or paste it if the box is empty).
- [ ] Paste something with more than 20,000 characters. You get the "Go Pro" offer.
- [ ] Run 4 handoffs in a row. The 4th says you've used today's 3 free ones. (Restart `npm run dev` to reset.)
- [ ] Switch your laptop to dark mode. The page switches too.
- [ ] Open it on your phone: run `npm run dev -- -H 0.0.0.0`, then open `http://<your-laptop-ip>:3000` on a phone on the same Wi-Fi.

## Step 2 · Real handoffs with a free Groq key (5 minutes)

1. Go to console.groq.com, sign in, open **API Keys**, create a key.
2. In `.env.local`:
   ```
   LLM_PROVIDER=groq
   GROQ_API_KEY=gsk_...your key...
   ```
3. Restart `npm run dev`.
4. Paste a real long chat of yours, ideally one where you changed your mind halfway. Read the handoff:
   - [ ] Is the **goal** right?
   - [ ] Are the **final** decisions there, not the ones you dropped?
   - [ ] Is the **latest** code there, not an old version?
   - [ ] Is the **next step** right?
   - [ ] Check the "key details kept" count and the list of missing ones.
5. Click **Open in Claude**, send it, and see if Claude continues properly without asking you to re-explain.

Never commit `.env.local` or paste your key anywhere public. It's already in `.gitignore`.

## Step 3 · Score accuracy (10 minutes)

With `npm run dev` running, in a second terminal:

```bash
node --env-file=.env.local scripts/eval.mjs
```

It runs every chat in `evals/` and prints a score. Add your own: copy `evals/sample-coding-chat.json`, paste a real chat into `"chat"`, and write 5–7 questions whose answers are only in that chat. Aim for 90%+.

Two ways to run it:

- **MoveMate only, the benchmark (keep it at 12/14 or better):**
  `EVAL_ONLY=movemate node --env-file=.env.local scripts/eval.mjs`
- **Every chat, fast mode (about 3 Groq requests per chat):**
  `EVAL_FAST=1 node --env-file=.env.local scripts/eval.mjs`
  It ends with a score per chat. The `x1`–`x6` chats cover ChatGPT, Gemini and unlabelled copies, coding and non-coding topics, and tiny to long chats.

From 14 December, Groq's free tier allows about 100 requests a day per model, and the grader uses Groq. One full fast run uses about 25 of them.

If the app switches from gemini-3.5-flash to the backup model, the reason is in `logs/model.log` (on your computer only; it never contains the chat).

A copy of the version that scored 12/14 is in `backups/baseline-12of14.zip`.

It uses your Groq key to grade too, so nothing extra is needed. If you hit Groq's free per-minute limit, wait a minute and run it again.

## Step 4 · Payments in test mode (10 minutes)

1. Sign up at razorpay.com, choose **Individual / Unregistered**. You can use **Test Mode** before your KYC is approved.
2. Dashboard → switch to **Test Mode** → Account & Settings → **API Keys** → generate. Copy both values into `.env.local`:
   ```
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   PASS_SECRET=<run: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
   ```
3. Restart, scroll to Pricing and click **Go Pro** (try both the $ and ₹ toggle).
4. Pay with one of Razorpay's test methods (their docs list test cards and a test UPI ID; no real money moves).
5. Check:
   - [ ] The label changes to "Pro · 100 left this month".
   - [ ] A long chat now works and the count goes down to 99.
   - [ ] Open the site in a private window, click **Restore it**, enter the payment ID (Dashboard → Transactions → Payments) and the email you typed at checkout. Your pack comes back with the same count.

## Step 5 · Before going live

- [ ] Fill in your details in `components/Policy.tsx`.
- [ ] Create a free Upstash Redis database and add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (the live site refuses to run without it, so limits can't fail silently).
- [ ] Deploy on Vercel and add every value from `.env.local` in Vercel's **Environment Variables**.
- [ ] Run Steps 1, 2 and 4 again on the live URL.
- [ ] Switch Razorpay to live keys only after your account is activated.
- [ ] For dollar payments: request International payments in the Razorpay dashboard (needs the live site with its policy pages).
