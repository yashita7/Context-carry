// Finds concrete details in the chat (URLs, file paths, env var names, versions, identifiers)
// that look IMPORTANT, and checks whether the handoff kept them. Deterministic, so it can't hallucinate.
//
// "Important" = mentioned several times, or mentioned near the end of the chat (current state).
// A good handoff is supposed to drop one-off trivia, so those aren't counted against it.

const PATTERNS: RegExp[] = [
  /https?:\/\/[^\s)<>\]"'`]+/g, // URLs
  /(?:^|[\s(`'"])((?:\.{0,2}\/)?(?:[\w.-]+\/)+[\w.-]+\.[a-z0-9]{1,6})(?=[\s)`'",:;]|$)/gim, // paths with a folder
  /\b[\w-]+\.(?:tsx?|jsx?|py|go|rs|java|kt|rb|php|cs|cpp|c|h|sql|ya?ml|toml|json|env|md|sh|css|html|ipynb)\b/g, // file names
  /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, // ENV_VAR_NAMES
  /\b@?[\w-]+(?:\/[\w-]+)?@\d+\.\d+(?:\.\d+)?\b/g, // pkg@1.2.3
  /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g, // snake_case identifiers (tables, columns, functions)
];

// Framework names that look like file names (Next.js, Node.js...).
const FRAMEWORK = /^[A-Z][A-Za-z0-9]*\.js$/;
const IGNORE = new Set(["USER:", "ASSISTANT:", "package.json", "README.md", "user_id", "created_at", "updated_at", "is_active"]);
const MAX_DETAILS = 15;

type Found = { count: number; lastPos: number };

export function extractDetails(chat: string): string[] {
  const found = new Map<string, Found>();
  for (const re of PATTERNS) {
    for (const m of chat.matchAll(re)) {
      const v = (m[1] || m[0]).trim().replace(/[.,;:]+$/, "");
      if (v.length < 4 || v.length > 200 || IGNORE.has(v) || v.includes("REDACTED") || FRAMEWORK.test(v)) continue;
      const f = found.get(v) || { count: 0, lastPos: 0 };
      f.count++;
      f.lastPos = Math.max(f.lastPos, m.index ?? 0);
      found.set(v, f);
    }
  }

  const tailStart = chat.length * 0.7; // last 30% of the chat ~ current state
  const isIdentifier = (v: string) => /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/.test(v);
  const important = [...found.entries()].filter(([v, f]) => {
    // Table/column names are background detail unless they're part of the current discussion.
    if (isIdentifier(v)) return f.count >= 3 && f.lastPos >= tailStart;
    return f.count >= 3 || (f.count >= 2 && f.lastPos >= tailStart);
  });

  // Merge duplicates: "supabase/migrations/006_x.sql" and "006_x.sql" are the same detail.
  // Keep the shortest form, since a handoff that mentions the long form also contains the short one.
  const names = important.map(([v]) => v).sort((a, b) => a.length - b.length);
  const kept: string[] = [];
  for (const v of names) {
    if (kept.some((k) => v.includes(k))) continue;
    kept.push(v);
  }

  return kept
    .map((v) => ({ v, f: found.get(v)! }))
    .sort((a, b) => b.f.count - a.f.count || b.f.lastPos - a.f.lastPos)
    .slice(0, MAX_DETAILS)
    .map(({ v }) => v);
}

export function checkDetails(details: string[], handoff: string) {
  const h = handoff.toLowerCase();
  const kept: string[] = [];
  const missing: string[] = [];
  for (const d of details) (h.includes(d.toLowerCase()) ? kept : missing).push(d);
  return { kept, missing };
}
