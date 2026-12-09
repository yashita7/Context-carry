// Talks to whichever model provider you configure.
// LLM_PROVIDER = groq | gemini | anthropic | openai | mock (mock needs no key).
// You can list backups, e.g. "groq,gemini": if the first is rate-limited or down, the next is tried.
// Only list providers whose data terms you're happy with (see README).

type Provider = "groq" | "gemini" | "anthropic" | "openai" | "mock";
export type Generated = { text: string; truncated: boolean; by?: string };

const MAX_OUTPUT = 8192;

/**
 * On your own computer (not on the live site), also write model problems to logs/model.log,
 * so the reason a model failed is still there after the terminal scrolls away.
 * Only status codes and short error messages: never the chat.
 */
function devLog(line: string) {
  if (process.env.NODE_ENV === "production") return;
  import("node:fs")
    .then((fs) => {
      fs.mkdirSync("logs", { recursive: true });
      fs.appendFileSync("logs/model.log", `${new Date().toISOString()} ${line}\n`);
    })
    .catch(() => {});
}

class ProviderError extends Error {
  constructor(message: string, public retryable: boolean, public status = 0) {
    super(message);
  }
}

// Groq's free tier allows ~8,000 tokens per minute, counting the instructions, the chat AND the
// output allowance. Roughly 3.5 characters per token (a safe estimate). A request that won't fit
// goes to Gemini first instead of wasting one of Groq's limited daily requests on a rejection.
const GROQ_TPM = Number(process.env.GROQ_TPM || 8_000);
const fitsGroqBudget = (system: string, user: string) =>
  (system.length + user.length) / 3.5 + Number(process.env.GROQ_MAX_OUTPUT || 2500) <= GROQ_TPM * 0.95;

/**
 * LLM_PROVIDER=auto picks for you:
 *  - normal chats  -> Groq first (fast, free, doesn't train on data), Gemini as backup
 *  - long chats    -> Gemini first (huge context), Groq as backup
 * Only providers that have a key are used. In production, Gemini is only used if GEMINI_PAID=1, or if
 * NEXT_PUBLIC_GEMINI_FREE_TIER=1, which also shows users a notice that Google may use what's sent.
 */
function autoOrder(system: string, user: string): Provider[] {
  const hasGroq = !!process.env.GROQ_API_KEY;
  const geminiAllowed =
    !!process.env.GEMINI_API_KEY &&
    (process.env.NODE_ENV !== "production" || process.env.GEMINI_PAID === "1" || process.env.NEXT_PUBLIC_GEMINI_FREE_TIER === "1");
  const fitsGroq = fitsGroqBudget(system, user);
  const order: Provider[] = [];
  if (fitsGroq) {
    if (hasGroq) order.push("groq");
    if (geminiAllowed) order.push("gemini");
  } else {
    if (geminiAllowed) order.push("gemini");
    if (hasGroq) order.push("groq");
  }
  if (process.env.ANTHROPIC_API_KEY) order.push("anthropic");
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL) order.push("openai");
  return order.length ? order : ["mock"];
}

export async function generate(system: string, user: string): Promise<Generated> {
  const setting = (process.env.LLM_PROVIDER || "auto").trim();
  const list = setting === "auto" ? autoOrder(system, user) : (setting.split(",").map((p) => p.trim()) as Provider[]);
  const failures: { provider: Provider; error: ProviderError }[] = [];
  for (const p of list) {
    const started = Date.now();
    try {
      const out = await callOne(p, system, user);
      out.by = out.by || p;
      console.log(`Handoff written by ${out.by} in ${((Date.now() - started) / 1000).toFixed(1)}s (${user.length.toLocaleString()} chars in)`);
      devLog(`OK ${out.by} in ${((Date.now() - started) / 1000).toFixed(1)}s (${user.length} chars in)`);
      return out;
    } catch (e) {
      // Any failure (rate limit, too long, outage, network) -> try the next provider.
      const err = e instanceof ProviderError ? e : new ProviderError("The AI model couldn't be reached. Try again.", true);
      failures.push({ provider: p, error: err });
      console.error(`Provider ${p} failed:`, (e as Error).message);
    }
  }
  // Show the most useful reason: "busy" beats "too long" (busy means: try again in a minute).
  const busy = failures.find((f) => /busy|overloaded/i.test(f.error.message));
  throw (busy || failures[0])?.error ?? new Error("No AI model is configured.");
}

async function callOne(provider: Provider, system: string, user: string): Promise<Generated> {
  if (provider === "groq") {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${need("GROQ_API_KEY")}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.2,
        // Groq's free tier counts input + max output against an 8,000 tokens-per-minute budget,
        // so keep the output cap modest. Raise it on a paid Groq plan.
        max_completion_tokens: Number(process.env.GROQ_MAX_OUTPUT || 2500),
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    const data = await check(res, provider);
    const choice = data.choices?.[0];
    return { text: choice?.message?.content || "", truncated: choice?.finish_reason === "length", by: `groq · ${process.env.GROQ_MODEL || "openai/gpt-oss-120b"}` };
  }

  if (provider === "gemini") {
    // Try the main model, then a lighter one (separate quota, faster). Retry once on overload.
    const models = [
      process.env.GEMINI_MODEL || "gemini-3.5-flash",
      process.env.GEMINI_FALLBACK_MODEL || "gemini-3.1-flash-lite",
    ].filter((m, i, a) => m && a.indexOf(m) === i);
    let lastErr: Error = new ProviderError("The AI model couldn't process this chat. Try again.", true);
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          return await callGemini(model, system, user, attempt === 0);
        } catch (e) {
          lastErr = e as Error;
          const status = e instanceof ProviderError ? e.status : 0;
          if (!(e instanceof ProviderError)) devLog(`ERROR gemini:${model} network: ${String((e as Error).message).slice(0, 160)}`);
          devLog(`gemini:${model} attempt ${attempt + 1} failed (status ${status || "none"}), ${(status === 503 || status === 500 || status === 400) && attempt === 0 ? (status === 400 ? "retrying without thinking" : "retrying") : "moving on"}`);
          if (status === 503 || status === 500) {
            await new Promise((r) => setTimeout(r, 2000)); // overloaded: short wait, retry
            continue;
          }
          if (status === 400 && attempt === 0) continue; // retry once without the thinking setting
          break; // 429 / other: move to the fallback model
        }
      }
    }
    throw lastErr;
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": need("ANTHROPIC_API_KEY"),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
        max_tokens: MAX_OUTPUT,
        temperature: 0.2,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    const data = await check(res, provider);
    return {
      text: (data.content || [])
        .map((b: { type: string; text?: string }) => (b.type === "text" ? b.text : ""))
        .join(""),
      truncated: data.stop_reason === "max_tokens",
    };
  }

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${need("OPENAI_API_KEY")}` },
      body: JSON.stringify({
        model: need("OPENAI_MODEL"),
        max_completion_tokens: MAX_OUTPUT,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    const data = await check(res, provider);
    const choice = data.choices?.[0];
    return { text: choice?.message?.content || "", truncated: choice?.finish_reason === "length" };
  }

  return { text: mockHandoff(user), truncated: false };
}

async function callGemini(model: string, system: string, user: string, withThinking: boolean): Promise<Generated> {
  const generationConfig: Record<string, unknown> = { temperature: 0.2, maxOutputTokens: MAX_OUTPUT };
  // Summarising doesn't need deep reasoning; a low thinking level is much faster than the default.
  if (withThinking) generationConfig.thinkingConfig = { thinkingLevel: process.env.GEMINI_THINKING || "LOW" };
  const res = await fetch(`${process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta"}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": need("GEMINI_API_KEY") },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig,
    }),
  });
  const data = await check(res, `gemini:${model}`);
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p: { text?: string; thought?: boolean }) => (p.thought ? "" : p.text || "")).join("");
  if (!text.trim()) {
    devLog(`ERROR gemini:${model} empty answer (finishReason ${cand?.finishReason || "none"}, blockReason ${data.promptFeedback?.blockReason || "none"})`);
    throw new ProviderError("The AI model returned an empty answer. Try again.", true);
  }
  return { text, truncated: cand?.finishReason === "MAX_TOKENS", by: `gemini · ${model}` };
}

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Server is missing ${name}`);
    throw new ProviderError("The site isn't fully set up yet. Try again later.", true);
  }
  return v;
}

async function check(res: Response, label = "") {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Log status only, never the request body (it contains the user's chat).
    const detail = String(data?.error?.message || data?.error?.type || data?.error?.status || "").slice(0, 200);
    console.error(`Model provider error ${label} ${res.status}: ${detail}`);
    devLog(`ERROR ${label} ${res.status}: ${detail}`);
    if (res.status === 413 || data?.error?.code === "context_length_exceeded") {
      throw new ProviderError("This chat is too long for the free AI model. Paste only the most recent part, or switch the server to a model with a bigger limit.", true, res.status);
    }
    throw new ProviderError(
      res.status === 429
        ? "The AI model is busy right now (free-tier limit). Try again in a minute."
        : res.status >= 500
          ? "The AI model is overloaded right now. Try again in a minute."
          : "The AI model couldn't process this chat. Try again.",
      true,
      res.status
    );
  }
  return data;
}

// Lets you run and demo the whole app locally with no API key.
function mockHandoff(user: string): string {
  const chat = user.split("<conversation>\n")[1]?.split("\n</conversation>")[0] || "";
  const lines = chat.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = lines.slice(0, 3).join(" ").slice(0, 300);
  const last = lines.slice(-4).join(" ").slice(0, 400);
  return `## Goal
(Mock mode — set LLM_PROVIDER to get a real handoff.) The user started with: "${first}"

## Current state
The conversation is ${lines.length} lines long. It ended with: "${last}"

## Your first move
Confirm in one line that you understand where things stand, then continue from the last message.`;
}
