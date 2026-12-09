// Picks out sentences a handoff must not lose or distort: named risks, status labels,
// blockers, explicit "don't" rules, decisions and next steps. They're passed to the model as a
// checklist alongside the full chat. Deterministic, so it can't invent anything.

const SIGNALS: RegExp[] = [
  /\b(biggest|main|key|major)\b[^.\n]{0,30}\brisk\b/i,
  /\brisk\b/i,
  /\bblocker\b/i,
  /\b(VERIFIED|UNVERIFIED|IMPLEMENTED|PLANNED|BROKEN)\b/,
  /\b(do not|don't|never|must not|not yet|not now|ruled out|rejected|instead of)\b/i,
  /\b(decided|decision|we will|we'll use|going with|chose)\b/i,
  /\b(next step|next sprint|immediate objective|first move|todo|deadline)\b/i,
  /\bP[0-3]\b/,
  /\b(need to (confirm|check|see|verify)|must be checked|should (verify|check)|red herring|not proof|dead end)\b/i,
];

const STATUS_ONLY = /^(NOT YET FULLY VERIFIED|NOT YET VERIFIED|VERIFIED|UNVERIFIED|IMPLEMENTED|PLANNED|DEFINED|BROKEN|IN PROGRESS|DONE|PENDING|BLOCKED)$/i;

/**
 * Joins "FOUNDATION" + next line "IMPLEMENTED" into "FOUNDATION: IMPLEMENTED".
 * A run of status words on their own lines (PLANNED / IMPLEMENTED / VERIFIED ...) is a list of
 * labels the user wants used, not a status table, so it becomes one "Status labels to use" line.
 */
export function joinStatusPairs(raw: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i];
    if (STATUS_ONLY.test(line)) {
      // Collect a run of consecutive status-only lines.
      let j = i;
      while (j + 1 < raw.length && STATUS_ONLY.test(raw[j + 1])) j++;
      if (j - i + 1 >= 3) {
        out.push(`Status labels to use: ${raw.slice(i, j + 1).join(" / ")}`);
        i = j;
        continue;
      }
      const prev = out[out.length - 1];
      if (prev !== undefined && prev.length > 0 && prev.length <= 60 && !prev.includes(":") && !STATUS_ONLY.test(prev)) {
        out[out.length - 1] = `${prev}: ${line}`;
        continue;
      }
    }
    out.push(line);
  }
  return out;
}

const MAX_LINES = 60;
const MAX_CHARS = 7_000;

export function extractAnchors(chat: string): string[] {
  const lines = joinStatusPairs(
    chat
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l.length > 0)
  ).filter((l) => l.length >= 12 && l.length <= 400 && !/^[`#=\-*|]{3,}/.test(l));

  const scored = lines.map((text, i) => {
    let score = 0;
    for (const re of SIGNALS) if (re.test(text)) score += 1;
    if (/\b(biggest|main|key|major)\b[^.\n]{0,30}\brisk\b/i.test(text)) score += 3; // named top risks matter most
    if (/: (NOT YET FULLY VERIFIED|NOT YET VERIFIED|VERIFIED|UNVERIFIED|IMPLEMENTED|PLANNED|DEFINED|BROKEN)$/i.test(text)) score += 2; // status table rows
    if (text.startsWith("Status labels to use:")) score += 4; // the user's own status vocabulary
    if (score > 0) score += (i / lines.length) * 1.5; // later lines reflect the current state
    return { text, i, score };
  });

  const seen = new Set<string>();
  const picked = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .filter((s) => {
      const key = s.text.toLowerCase().slice(0, 80);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_LINES)
    .sort((a, b) => a.i - b.i); // back to chat order

  const out: string[] = [];
  let used = 0;
  for (const p of picked) {
    if (used + p.text.length > MAX_CHARS) break;
    out.push(p.text);
    used += p.text.length;
  }
  return out;
}
