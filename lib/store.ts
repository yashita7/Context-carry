// Tiny counter store. Uses Upstash Redis (REST, free tier) when configured,
// otherwise an in-memory Map that is only good for local development.

// Accept the REST URL with or without https:// and a trailing slash. A redis:// URL is the wrong one.
const RAW_URL = (process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/^["']|["']$/g, "");
const URL_ = RAW_URL ? (/^https?:\/\//.test(RAW_URL) ? RAW_URL : `https://${RAW_URL}`).replace(/\/+$/, "") : "";
const TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim().replace(/^["']|["']$/g, "");
const mem = new Map<string, { v: number; exp: number }>();

export const storeConfigured = () => !!(URL_ && TOKEN);

async function redis(commands: (string | number)[][]): Promise<{ result?: unknown; error?: string }[]> {
  if (/^rediss?:/.test(RAW_URL)) {
    throw new Error("UPSTASH_REDIS_REST_URL is the redis:// address. Use the https:// REST URL from Upstash instead.");
  }
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`Counter store error ${res.status}${res.status === 401 ? " (check UPSTASH_REDIS_REST_TOKEN)" : ""}: ${detail}`);
  }
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  const bad = out.find((r) => r && r.error);
  if (bad) throw new Error(`Counter store command failed: ${bad.error}`);
  return out;
}

/** Adds `by` to a counter and returns the new value. Sets the expiry on first write. */
export async function incr(key: string, ttlSeconds: number, by = 1): Promise<number> {
  if (storeConfigured()) {
    // INCRBY, then set the expiry only if the key has none yet (TTL -1). Works on every Redis version.
    const [r, t] = await redis([
      ["INCRBY", key, by],
      ["TTL", key],
    ]);
    if (Number(t.result) === -1) await redis([["EXPIRE", key, ttlSeconds]]);
    return Number(r.result);
  }
  const now = Date.now();
  const cur = mem.get(key);
  const live = cur && cur.exp > now ? cur : { v: 0, exp: now + ttlSeconds * 1000 };
  live.v += by;
  mem.set(key, live);
  return live.v;
}

export async function get(key: string): Promise<number> {
  if (storeConfigured()) {
    const [r] = await redis([["GET", key]]);
    return Number(r.result || 0);
  }
  const cur = mem.get(key);
  return cur && cur.exp > Date.now() ? cur.v : 0;
}

/** Sets a key only if it doesn't exist. Returns true if this call set it. */
export async function setOnce(key: string, value: string, ttlSeconds: number): Promise<boolean> {
  if (storeConfigured()) {
    const [r] = await redis([["SET", key, value, "NX", "EX", ttlSeconds]]);
    return r.result === "OK";
  }
  if (mem.has(key)) return false;
  mem.set(key, { v: 1, exp: Date.now() + ttlSeconds * 1000 });
  return true;
}

/** Reads a text value (used to cache the example's handoff). Returns null when missing. */
export async function getText(key: string): Promise<string | null> {
  if (storeConfigured()) {
    const [r] = await redis([["GET", key]]);
    return typeof r.result === "string" ? r.result : null;
  }
  const cur = textMem.get(key);
  return cur && cur.exp > Date.now() ? cur.v : null;
}

export async function setText(key: string, value: string, ttlSeconds: number): Promise<void> {
  if (storeConfigured()) {
    await redis([["SET", key, value, "EX", ttlSeconds]]);
    return;
  }
  textMem.set(key, { v: value, exp: Date.now() + ttlSeconds * 1000 });
}
const textMem = new Map<string, { v: string; exp: number }>();
