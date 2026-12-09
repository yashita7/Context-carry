// Measures handoff accuracy: does a fresh AI, given ONLY the handoff, know what it needs to?
//
// 1. Start the app:            npm run dev
// 2. Put test chats in evals/: { "name", "chat", "questions": [{ "q", "expect" }] }
//    Use your own real chats. Write questions whose answers are only in the chat,
//    especially decisions that CHANGED and ideas that were REJECTED.
// 3. Run (second Terminal tab): node --env-file=.env.local scripts/eval.mjs
//
// Grading uses Groq if GROQ_API_KEY is set, otherwise Gemini. Set EVAL_PROVIDER to force one.
// Only run one file:  EVAL_ONLY=movemate node --env-file=.env.local scripts/eval.mjs
// Fast mode (asks all of a chat's questions in one call and grades them in one more, so about
// 3 requests per chat instead of 2 per question; use it for the whole set):
//   EVAL_FAST=1 node --env-file=.env.local scripts/eval.mjs

import fs from "node:fs";
import path from "node:path";

const BASE = process.env.EVAL_BASE_URL || "http://localhost:3000";
const dir = path.join(process.cwd(), "evals");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function grader() {
  let p = (process.env.EVAL_PROVIDER || process.env.LLM_PROVIDER || "auto").split(",")[0].trim();
  if (p === "auto") p = process.env.GROQ_API_KEY ? "groq" : process.env.GEMINI_API_KEY ? "gemini" : "";
  return p;
}

async function askOnce(prompt, maxTokens = 600) {
  const p = grader();
  if (p === "groq") {
    const r = await fetch(`${process.env.EVAL_GROQ_BASE || "https://api.groq.com/openai/v1"}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0,
        max_completion_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`Groq error ${r.status}: ${d?.error?.message || ""}`);
    return (d.choices?.[0]?.message?.content || "").trim();
  }
  if (p === "gemini") {
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, thinkingConfig: { thinkingLevel: "LOW" } },
      }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`Gemini error ${r.status}: ${d?.error?.message || ""}`);
    return (d.candidates?.[0]?.content?.parts || []).map((x) => x.text || "").join("").trim();
  }
  if (p === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5", max_tokens: maxTokens, temperature: 0, messages: [{ role: "user", content: prompt }] }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`Anthropic error ${r.status}: ${d?.error?.message || ""}`);
    return (d.content || []).map((b) => b.text || "").join("").trim();
  }
  throw new Error("No grader: add GROQ_API_KEY or GEMINI_API_KEY to .env.local (or set EVAL_PROVIDER)");
}

// Free tiers allow only a few requests a minute: pace the calls and retry when rate-limited.
async function ask(prompt, maxTokens) {
  for (let attempt = 0; ; attempt++) {
    try {
      const out = await askOnce(prompt, maxTokens);
      await sleep(Number(process.env.EVAL_DELAY_MS || 2500));
      return out;
    } catch (e) {
      if (!/429|rate|busy|quota/i.test(String(e.message)) || attempt >= 4) throw e;
      console.log("    (free-tier limit hit, waiting 30s…)");
      await sleep(30_000);
    }
  }
}

const only = process.env.EVAL_ONLY;
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && (!only || f.includes(only)));
console.log(`Grading with: ${grader() || "(none)"}`);
let total = 0;
let passed = 0;
const summary = [];

// Reads "1. ...", "2. ..." lines into an array (missing numbers stay empty).
function numbered(text, n) {
  const out = new Array(n).fill("");
  let cur = -1;
  for (const line of text.split("\n")) {
    const m = line.match(/^\W*(?:ANSWER|VERDICT)\s*(\d+)\s*[:.)-]\**\s*(.*)$/i);
    if (m && +m[1] >= 1 && +m[1] <= n) {
      cur = +m[1] - 1;
      if (!out[cur]) out[cur] = m[2].trim();
      else cur = -1;
    } else if (cur >= 0 && line.trim()) {
      // An answer that runs over several lines (e.g. a bulleted list) keeps all of them.
      out[cur] += " " + line.trim();
    }
  }
  return out;
}

for (const f of files) {
  const tc = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  const startPassed = passed;
  console.log(`\n${tc.name}: writing handoff (long chats can take up to a minute)…`);
  // The grader shares Groq's per-minute token limit with the app. Pause between chats so grading
  // doesn't push the next handoff onto the backup model (which wouldn't happen for a real user).
  if (files.indexOf(f) > 0 && grader() === "groq") await sleep(Number(process.env.EVAL_PAUSE_MS ?? 30_000));
  const started = Date.now();
  const res = await fetch(`${BASE}/api/handoff`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat: tc.chat, mode: "continue" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.log(`✗ ${data.error || res.status}\n  (the Terminal running "npm run dev" shows which AI failed and why)`);
    summary.push(` -/${tc.questions.length}  ${tc.name} (handoff failed: ${data.error || res.status})`);
    continue;
  }
  const secs = Math.round((Date.now() - started) / 1000);
  const ratio = Math.round((1 - data.handoff.length / tc.chat.length) * 100);
  const size = ratio >= 0 ? `${ratio}% shorter than the chat` : `${-ratio}% longer than the chat (normal for very short chats)`;
  console.log(`  done in ${secs}s, handoff is ${size}${data.by ? `, written by ${data.by}` : ""}`);
  if (data.added) console.log(`  the model left out ${data.added} exact detail(s) or decision line(s); they were added from the chat`);
  if (process.env.EVAL_SAVE) {
    const out = path.join(dir, `${path.basename(f, ".json")}.output.md`);
    fs.writeFileSync(out, data.handoff);
    console.log(`  saved to ${out}`);
  }

  if (process.env.EVAL_FAST) {
    // All questions in one call, all verdicts in one more.
    const list = tc.questions.map((x, i) => `${i + 1}. ${x.q}`).join("\n");
    const answersRaw = await ask(
      `You are continuing someone's work. All you know is this handoff:\n\n${data.handoff}\n\nAnswer each question in one or two sentences, using only the handoff. If the handoff doesn't say, answer NOT IN HANDOFF. Put each answer on its own line in the form "ANSWER <number>: <answer>".\n\n${list}`,
      3000
    );
    const answers = numbered(answersRaw, tc.questions.length);
    const checks = tc.questions.map((x, i) => `Item ${i + 1}\nExpected fact: ${x.expect}\nAnswer given: ${answers[i] || "(no answer)"}`).join("\n\n");
    const verdictRaw = await ask(
      `For each item, does the answer state the expected fact correctly (wording can differ)? Reply with one line per item in the form "VERDICT <number>: YES" or "VERDICT <number>: NO", and nothing else.\n\n${checks}`,
      2000
    );
    const verdicts = numbered(verdictRaw, tc.questions.length);
    let filePassed = 0;
    tc.questions.forEach((x, i) => {
      const ok = /^\W*yes/i.test(verdicts[i] || "");
      total++;
      if (ok) { passed++; filePassed++; }
      console.log(`  ${ok ? "✓" : "✗"} ${x.q}${ok ? "" : `\n      expected: ${x.expect}\n      got:      ${answers[i] || "(no answer)"}`}`);
    });
    summary.push(`${String(filePassed).padStart(2)}/${tc.questions.length}  ${tc.name}`);
    if (data.truncated) console.log("  ! handoff was cut off by the output limit");
    continue;
  }

  for (const { q, expect } of tc.questions) {
    const answer = await ask(
      `You are continuing someone's work. All you know is this handoff:\n\n${data.handoff}\n\nQuestion: ${q}\nAnswer in one or two sentences, using only the handoff. If it doesn't say, answer NOT IN HANDOFF.`
    );
    const verdict = await ask(
      `Expected fact: ${expect}\nAnswer given: ${answer}\n\nDoes the answer state the expected fact correctly (wording can differ)? Reply with only YES or NO.`
    );
    const ok = /^\W*yes/i.test(verdict);
    total++;
    if (ok) passed++;
    console.log(`  ${ok ? "✓" : "✗"} ${q}${ok ? "" : `\n      expected: ${expect}\n      got:      ${answer}`}`);
  }
  summary.push(`${String(passed - startPassed).padStart(2)}/${tc.questions.length}  ${tc.name}`);
  if (data.truncated) console.log("  ! handoff was cut off by the output limit");
}

if (summary.length > 1) console.log(`\nPer chat:\n${summary.map((l) => `  ${l}`).join("\n")}`);
console.log(`\nScore: ${passed}/${total} (${total ? Math.round((passed / total) * 100) : 0}%)`);
