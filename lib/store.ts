// Tiny counter store. Uses Upstash Redis (REST, free tier) when configured,
// otherwise an in-memory Map that is only good for local development.

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map<string, { v: number; exp: number }>();

export const storeConfigured = () => !!(URL_ && TOKEN);

async function redis(commands: (string | number)[][]): Promise<{ result: unknown }[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Counter store error ${res.status}`);
  return res.json();
}

/** Adds `by` to a counter and returns the new value. Sets the expiry on first write. */
export async function incr(key: string, ttlSeconds: number, by = 1): Promise<number> {
  if (storeConfigured()) {
    const [r] = await redis([
      ["INCRBY", key, by],
      ["EXPIRE", key, ttlSeconds, "NX"],
    ]);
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
