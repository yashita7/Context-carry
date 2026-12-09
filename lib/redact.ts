// Runs in the browser, before the chat ever leaves the user's machine.

const RULES: { name: string; re: RegExp }[] = [
  { name: "PRIVATE_KEY", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  { name: "ANTHROPIC_KEY", re: /sk-ant-[A-Za-z0-9_\-]{20,}/g },
  { name: "OPENAI_KEY", re: /sk-(?:proj-)?[A-Za-z0-9_\-]{20,}/g },
  { name: "GITHUB_TOKEN", re: /\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/g },
  { name: "AWS_KEY", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "GOOGLE_KEY", re: /\bAIza[0-9A-Za-z_\-]{35}\b/g },
  { name: "SLACK_TOKEN", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g },
  { name: "RAZORPAY_KEY", re: /\brzp_(?:live|test)_[A-Za-z0-9]{10,}/g },
  { name: "STRIPE_KEY", re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g },
  { name: "JWT", re: /\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g },
  { name: "DB_URL_PASSWORD", re: /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s\/]+:)[^@\s]+(@)/g },
  { name: "BEARER", re: /\b(Bearer\s+)[A-Za-z0-9._\-]{20,}/g },
  // name = value / name: value, where the name looks secret and the value looks like a credential
  // (8+ chars with a digit, or 16+ chars). Skips things like "token: string" or "TOKEN_LIMIT = 4096".
  {
    name: "SECRET_VALUE",
    re: /\b((?:[A-Za-z0-9_]*(?:secret|token|password|passwd|pwd|api_?key|private_?key|access_?key)[A-Za-z0-9_]*)["']?\s*[=:]\s*["']?)(?!\[REDACTED)(?:(?=[^\s"',;]*\d)[^\s"',;]{8,}|[^\s"',;]{16,})/gi,
  },
];

export function redact(text: string): { text: string; count: number; kinds: string[] } {
  let count = 0;
  const kinds = new Set<string>();
  let out = text;
  for (const { name, re } of RULES) {
    out = out.replace(re, (...m: string[]) => {
      count++;
      kinds.add(name);
      // Rules with capture groups keep the prefix (e.g. "DB_PASSWORD=") and the suffix ("@").
      const groups = m.slice(1, -2).filter((g) => typeof g === "string");
      if (groups.length === 2) return `${groups[0]}[REDACTED_${name}]${groups[1]}`;
      if (groups.length === 1) return `${groups[0]}[REDACTED_${name}]`;
      return `[REDACTED_${name}]`;
    });
  }
  return { text: out, count, kinds: [...kinds] };
}
