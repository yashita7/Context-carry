// Reads the chat's own status table ("FOUNDATION: IMPLEMENTED", "FOREIGN KEYS: VERIFIED", ...)
// and checks the handoff doesn't upgrade anything to VERIFIED that the chat didn't verify.
// Deterministic: it only compares text, so it can't hallucinate.

import { joinStatusPairs } from "./anchors";

const ROW = /^[-*•\s]*([A-Za-z0-9][A-Za-z0-9 /&()._-]{1,58}?):\s*(NOT YET FULLY VERIFIED|NOT YET VERIFIED|UNVERIFIED|VERIFIED|IMPLEMENTED|PLANNED|DEFINED|BROKEN|IN PROGRESS|BLOCKED|NOT STARTED|DONE|PENDING|TODO|WAITING FOR REVIEW)\s*$/i;

export type StatusRow = { name: string; status: string };

export function extractStatusTable(chat: string): StatusRow[] {
  const lines = joinStatusPairs(
    chat
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean)
  );
  const latest = new Map<string, StatusRow>(); // later rows override earlier ones
  for (const l of lines) {
    const m = l.match(ROW);
    if (!m) continue;
    const name = m[1].trim();
    if (/^status labels/i.test(name)) continue;
    latest.set(name.toUpperCase(), { name, status: m[2].toUpperCase() });
  }
  return [...latest.values()];
}

const isVerified = (s: string) => s === "VERIFIED";
// Status labels are written in capitals; lowercase "verified" is ordinary prose and isn't checked.
const CLAIM = /^\s*(?:IMPLEMENTED\s*(?:&|and|\+)\s*)?VERIFIED\b/;

export type StatusMismatch = { name: string; chatStatus: string; line: string };

/** Splits "- **Sprint 1A (Foundation):** IMPLEMENTED & VERIFIED (...)" into its label and the status text after it. */
function splitLabel(line: string): { label: string; rest: string } | null {
  const plain = line.replace(/\*\*|__/g, "");
  const i = plain.indexOf(":");
  if (i < 1 || i > 80) return null;
  return { label: plain.slice(0, i).replace(/^[-*•\s\d.]+/, "").toLowerCase(), rest: plain.slice(i + 1) };
}

/** Lines whose label claims VERIFIED for an item the chat only gave a weaker status. */
export function findStatusMismatches(table: StatusRow[], handoff: string): StatusMismatch[] {
  // Longest names first, so "DATABASE FOUNDATION" wins over "FOUNDATION".
  const rows = [...table].sort((a, b) => b.name.length - a.name.length);
  const out: StatusMismatch[] = [];
  for (const line of handoff.split("\n")) {
    const parts = splitLabel(line);
    if (!parts || !CLAIM.test(parts.rest)) continue;
    const row = rows.find((r) => new RegExp(`\\b${r.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(parts.label));
    if (!row || isVerified(row.status) || row.status === "DEFINED") continue;
    out.push({ name: row.name, chatStatus: row.status, line: line.trim() });
  }
  return out;
}

/** Replaces the over-claimed status right after the label with the chat's own status. Prose later in the line is left alone. */
export function fixStatusLine(handoff: string, m: StatusMismatch): string {
  const fixedLine = m.line.replace(/(:(?:\*\*|__)?\s*)(?:IMPLEMENTED\s*(?:&|and|\+)\s*)?VERIFIED\b/, `$1${m.chatStatus}`);
  return handoff.replace(m.line, fixedLine);
}
