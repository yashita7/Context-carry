// Hard facts a newcomer can't guess: run commands, versions, migration and file names,
// function names, headers and short quoted phrases. Found with plain code (no AI), so they're
// the same every time. The model is told to include them, and anything it still leaves out is
// appended to the handoff together with the chat lines it came from.

export type Fact = { key: string; kind: "command" | "version" | "file" | "function" | "header" | "email" | "phrase"; context: string; at?: number };

const CMD = /^\s*(?:\$\s*)?(cd|npm|npx|pnpm|yarn|bun|uvicorn|pip3?|python3?|node|docker(?:-compose)?|docker compose|supabase|alembic|make|go|cargo|poetry|source|git)\s+\S/;
// Commands written inside a sentence ("build is npm run build, then npm run zip").
const INLINE_CMD = /\b(?:(?:npm|pnpm|yarn|bun) (?:run [\w:.-]+|install|ci|test|start|dev|build)|npx [\w@./-]+(?: [\w@./-]+)?|git (?:push|pull|rebase|checkout|switch|merge|stash|reset|cherry-pick)(?: --?[\w-]+)*)\b/g;
const FILE = /\b[\w./-]*?([\w-]+\.(?:sql|tsx?|jsx?|py|toml|ya?ml|mjs|cjs|prisma|sh|go|rs))\b/g;
const FUNC = /\b([a-z_][a-zA-Z0-9_]{3,})\(\)/g;
const HEADER = /\b(X-[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)+)\b/g;
const VERSION = /(?<![\w.])(\d{1,3}\.\d{1,3}\.\d{1,4})(?![\w-]|\.\d)/g; // a full stop after it is fine
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g;
const QUOTED = /["“]([A-Za-z][A-Za-z' -]{4,40})["”]/g;

// Lines of code inside the chat: the context stops there, so snippets don't end in half a function call.
const CODE = /^(from\s+\S+\s+import|import\s|const\s|let\s|var\s|def\s|class\s|return\b|[{}\])]|<\/?[a-z])|[=({,[]\s*$|^[\w.]+\s*=\s|;\s*$/;
const SPEAKER = /^(USER|ASSISTANT):$/;
const CHANGE = /\b(replac\w*|removed|instead of|switched|migrated|now uses|deprecated|superseded)\b/i;

// Common names that say nothing about the project.
const IGNORE = new Set(["package.json", "readme.md", "index.ts", "index.js", "main.py", "print()", "len()", "console.log()"]);
// Everyday built-in calls that say nothing about this project.
const COMMON_FUNCS = new Set(["toISOString", "toString", "getUser", "getTime", "now", "parse", "stringify", "json", "then", "map", "filter", "reduce", "push", "includes", "keys", "values", "entries", "trim", "split", "join", "slice", "query", "fetch", "log", "useState", "useEffect", "main", "init", "setup", "render", "list", "get", "set", "update", "delete", "create", "count", "select", "execute", "commit", "close", "open", "start", "stop", "run", "test", "print", "items", "append", "format"]);

const isCommandLine = (line: string) => {
  const t = line.trim();
  if (!CMD.test(t) || t.length > 90 || /[.:?!]$/.test(t)) return false;
  if (t.split(/\s+/).length > 9 || / = |\($/.test(t)) return false; // code, not a command
  if (/^source\s/.test(t) && !/\//.test(t)) return false; // "source of truth ..."
  if (/^python3?\s/.test(t) && !/(\.py\b|\s-m\s)/.test(t)) return false;
  if (/^go\s/.test(t) && !/^go (run|build|test|mod)\b/.test(t)) return false;
  if (/^git\s/.test(t) && !/^git (clone|checkout|switch|pull|push|rebase|merge|stash|reset|add|commit|fetch|cherry-pick|restore|branch|remote|tag)\b/.test(t)) return false;
  if (/^make\s/.test(t) && /\b(sure|it|the|a|this)\b/.test(t)) return false;
  return true;
};

/** The chat lines around line i, joined into one readable snippet (chats often put one item per line). */
function windowAt(lines: string[], i: number, key: string): string {
  const line = lines[i].trim();
  if (line.length > 160) {
    const at = Math.max(0, line.toLowerCase().indexOf(key.toLowerCase()));
    const start = Math.max(0, line.lastIndexOf(". ", at) + 1, at - 170);
    const end = Math.min(line.length, at + key.length + 150);
    return `${start > 0 ? "…" : ""}${line.slice(start, end).trim()}${end < line.length ? "…" : ""}`;
  }
  const take: string[] = [];
  // up to 3 short lines before and 2 after, stopping at long paragraphs
  for (let j = i - 1, n = 0; j >= 0 && n < 3; j--) {
    const t = lines[j].trim();
    if (!t || !/[A-Za-z0-9]/.test(t) || SPEAKER.test(t)) continue;
    if (t.length > 160 || CODE.test(t)) break;
    take.unshift(t);
    n++;
  }
  take.push(line);
  // After the mention, read up to 7 short lines on: the outcome often comes a few lines later.
  for (let j = i + 1, n = 0; j < lines.length && n < 7; j++) {
    const t = lines[j].trim();
    if (!t || !/[A-Za-z0-9]/.test(t) || SPEAKER.test(t)) continue;
    if (t.length > 200 || CODE.test(t)) break;
    take.push(t);
    n++;
  }
  return take.join(" / ").replace(/\s+/g, " ").slice(0, 560);
}

export function extractFacts(chat: string, max = 30): Fact[] {
  const lines = chat.split("\n");
  const found = new Map<string, { kind: Fact["kind"]; first: number; last: number; count: number; all: number[] }>();
  const add = (key: string, kind: Fact["kind"], i: number) => {
    if (!key || key.includes("REDACTED") || IGNORE.has(key.toLowerCase())) return;
    const k = found.get(key);
    if (k) {
      k.last = i;
      k.count++;
      k.all.push(i);
    } else found.set(key, { kind, first: i, last: i, count: 1, all: [i] });
  };

  const techPhrases = new Set<string>();
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (isCommandLine(line)) add(line.replace(/^\$\s*/, ""), "command", i);
    else for (const m of line.matchAll(INLINE_CMD)) add(m[0].trim(), "command", i);
    for (const m of line.matchAll(FILE)) if (!/^[A-Z][a-z]+\.js$/.test(m[1])) add(m[1], "file", i); // skip "Next.js", "Node.js"
    for (const m of line.matchAll(FUNC)) if (!COMMON_FUNCS.has(m[1])) add(`${m[1]}()`, "function", i);
    for (const m of line.matchAll(HEADER)) add(m[1], "header", i);
    for (const m of line.matchAll(EMAIL)) add(m[0], "email", i);
    const technical = /\b[\w-]+\.(?:sql|tsx?|jsx?|py|toml|ya?ml|mjs)\b|\w\(\)|\bX-[A-Z]/.test(line);
    for (const m of line.matchAll(QUOTED)) {
      add(m[1].trim(), "phrase", i);
      if (technical) techPhrases.add(m[1].trim());
    }
    // A version is only worth keeping if something near it says what it's the version of.
    if (!CODE.test(line)) for (const m of line.matchAll(VERSION)) { // versions inside code (e.g. a manifest) are noise
      if (/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(m[1]) && /\b(19|20)\d\d\b/.test(line)) continue; // dates
      add(m[1], "version", i);
    }
  });

  const total = lines.length || 1;
  const facts: (Fact & { score: number })[] = [];
  for (const [key, v] of found) {
    const recent = v.last / total > 0.6;
    // Thresholds: commands, versions, migrations, functions and headers matter even once.
    // File names and emails need a repeat or a recent mention; quoted phrases need a repeat.
    if (v.kind === "file" && !/\.sql$/.test(key) && v.count < 2 && !recent) continue;
    if (v.kind === "email" && v.count < 2) continue;
    // Quoted phrases: repeated ones, or a recent one next to a file or code name (e.g. "fixed types" beside middleware.ts).
    if (v.kind === "phrase" && (key.split(" ").length < 2 || (v.count < 2 && (v.last / total < 0.75 || !techPhrases.has(key))))) continue;
    const base = { command: 6, version: 5, header: 5, function: 5, file: /\.sql$/.test(key) ? 5 : 4, email: 3, phrase: 3 }[v.kind];
    const score = base + Math.min(v.count, 4) + (recent ? 2 : 0) + v.last / total; // ties go to the more recent
    // For a fact mentioned several times, the first mention usually explains it and the last shows where it stands.
    // The first mention usually explains what it is. For the "later" mention, prefer one that says what changed.
    const probe = key.split(" ")[0];
    const ctx = windowAt(lines, v.first, probe).slice(0, 560);
    const rest = v.all.slice(1).map((i) => windowAt(lines, i, probe));
    const later = (rest.filter((w) => CHANGE.test(w)).pop() || rest.pop() || "").slice(0, 220);
    const context = later && !ctx.includes(later) && !later.includes(ctx) ? `${ctx} … later: ${later}` : ctx;
    facts.push({ key, kind: v.kind, context, at: v.first, score });
  }

  facts.sort((a, b) => b.score - a.score);
  let phrases = 0;
  return facts.filter((f) => f.kind !== "phrase" || ++phrases <= 5).slice(0, max).map(({ score: _s, ...f }) => f);
}

const norm = (s: string) => s.toLowerCase().replace(/[`*_]/g, "").replace(/\s+/g, " ");

export function missingFacts(facts: Fact[], handoff: string): Fact[] {
  const h = norm(handoff);
  return facts.filter((f) => {
    const k = norm(f.key);
    if (h.includes(k)) return false;
    if (f.kind === "function" && h.includes(k.replace(/\(\)$/, ""))) return false;
    if (f.kind === "file" && h.includes(k.replace(/\.\w+$/, ""))) return false;
    return true;
  });
}

/** A section with the facts the handoff left out, each with the chat lines it came from. */
export function factsSection(missing: Fact[], maxChars = 4_000): string {
  if (!missing.length) return "";
  const commands = missing.filter((f) => f.kind === "command").sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const rest = missing.filter((f) => f.kind !== "command");
  let out = "## Exact details from the chat\nThe summary above left these out. They are copied from the chat; if anything here conflicts with the summary, the chat's latest message wins.\n";
  if (commands.length) out += `\nCommands mentioned in the chat (the summary says which were actually run):\n\`\`\`\n${commands.map((c) => c.key).join("\n")}\n\`\`\`\n`;
  if (rest.length) out += "\n";
  for (const f of rest) {
    const line = `- \`${f.key}\`: "${f.context.replace(/"/g, "'")}"\n`;
    if (out.length + line.length > maxChars) break;
    out += line;
  }
  return out.trimEnd();
}

// ---------------------------------------------------------------------------------------------
// Decisions in the user's own words. The model sometimes keeps a decision but drops what it
// replaced or why ("Supabase" without "replaced Firebase because of per-read pricing"), or reports
// the assistant's suggestion instead of what the user actually did ("--theirs" vs "used --ours").
// We find the user's lines that set or change a decision, and if a key term from one of them is
// missing from the handoff, we add that line word for word.

const DECISION = /\b(switch(?:ing|ed)? to|going with|go with|instead of|replac(?:e|ed|ing)|changed? to|move[sd]? to|drop(?:ped|ping)?|rul(?:e|ed) out|no longer|not anymore|rather than|raised|lowered|decided|agreed|for sure|i'll use|we'll use|used\s|let's use|but no\b|no paid|later\b|not now|scares? me|too (?:cheap|expensive|slow)|worked|fixed)\b/i;
const STOP = new Set(["The", "This", "That", "These", "Those", "It", "I", "We", "You", "And", "But", "Or", "So", "Ok", "OK", "Okay", "Also", "Then", "Now", "Yes", "No", "Hmm", "Actually", "Great", "Good", "Perfect", "Fine", "Thanks", "Let's", "If", "For", "With", "Next", "Here", "There", "My", "Our", "Your"]);

export type DecisionLine = { text: string; terms: string[]; unlabelled?: boolean };

/**
 * Names in the chat (Firestore, Supabase, Crashlytics): words written with a capital mid-sentence
 * at least as often as in lowercase. Ordinary words ("the", "next", "cookie") are mostly lowercase.
 */
function properNouns(chat: string): Set<string> {
  const caps = new Map<string, number>();
  for (const m of chat.matchAll(/(?<=[a-z0-9,;:(] )([A-Z][a-zA-Z0-9]{2,})\b/g)) {
    if (STOP.has(m[1]) || /^[A-Z]+$/.test(m[1]) && m[1].length > 5) continue; // skip shouted words like "ONE", "THE"
    caps.set(m[1].toLowerCase(), (caps.get(m[1].toLowerCase()) || 0) + 1);
  }
  const lower = new Map<string, number>();
  for (const m of chat.matchAll(/\b([a-z][a-z0-9]{2,})\b/g)) if (caps.has(m[1])) lower.set(m[1], (lower.get(m[1]) || 0) + 1);
  const out = new Set<string>();
  for (const [w, n] of caps) if (n >= (lower.get(w) || 0) && !/^(the|this|that|and|but|not|one|two|is|it|done|todo|note|new|next|yes|all)$/.test(w)) out.add(w);
  return out;
}

export function extractDecisionLines(chat: string, max = 8): DecisionLine[] {
  const nouns = properNouns(chat);
  const lines = chat.split("\n");
  const labelled = lines.some((l) => /^USER:/.test(l.trim()));
  let speaker = labelled ? "?" : "U"; // unlabelled chats: we can't tell who spoke, so read every line
  const found: DecisionLine[] = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (/^USER:/.test(l)) { speaker = "U"; continue; }
    if (/^ASSISTANT:/.test(l)) { speaker = "A"; continue; }
    if (speaker !== "U" || l.length < 15 || l.length > 500 || !DECISION.test(l) || CODE.test(l)) continue;
    const terms = new Set<string>();
    for (const m of l.matchAll(/[$₹€£]\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?%|(?<![\w-])--[a-z][\w-]+|\b\d+(?:\.\d+){1,3}\b/g)) terms.add(m[0].replace(/\s/g, ""));
    for (const w of l.match(/[A-Za-z][A-Za-z0-9]+/g) || []) if (nouns.has(w.toLowerCase())) terms.add(w);
    if (terms.size) found.push({ text: l.length > 320 ? `${l.slice(0, 320)}…` : l, terms: [...terms], unlabelled: !labelled });
  }
  // Later decisions matter most: keep the last ones.
  return found.slice(-max);
}

export function missingDecisionLines(decisions: DecisionLine[], handoff: string): DecisionLine[] {
  const h = handoff.toLowerCase().replace(/[`*_]/g, "");
  return decisions.filter((d) => {
    const gone = d.terms.filter((t) => !h.includes(t.toLowerCase()));
    if (!d.unlabelled) return gone.length > 0;
    // Without speaker labels the line may be the assistant's, so ask for stronger evidence:
    // a missing number or flag, or at least two missing names.
    return gone.some((t) => /\d|^--/.test(t)) || gone.length >= 2;
  });
}

export function decisionsSection(missing: DecisionLine[], maxChars = 1_600): string {
  if (!missing.length) return "";
  let out = "In the user's own words (these set or changed a decision; trust them over the summary if they differ):\n";
  for (const d of missing) {
    const line = `- "${d.text.replace(/"/g, "'")}"\n`;
    if (out.length + line.length > maxChars) break;
    out += line;
  }
  return out.trimEnd();
}
