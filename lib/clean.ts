// Removes UI clutter that comes along when you select-all and copy a chat page,
// and turns the apps' speaker markers into clear labels. Runs in the browser.

const NOISE = [
  /^copy( code)?$/i,
  /^copied!?$/i,
  /^edit( message)?$/i,
  /^share$/i,
  /^retry$/i,
  /^regenerate( response)?$/i,
  /^(good|bad) response$/i,
  /^read aloud$/i,
  /^thought for \d+\s*(s|sec|seconds|m|min|minutes)$/i,
  /^thinking…?$/i,
  /^searching the web…?$/i,
  /^chatgpt can make mistakes.*$/i,
  /^claude can make mistakes.*$/i,
  /^gemini (can|may) (make mistakes|display inaccurate).*$/i,
  /^new chat$/i,
  /^search chats$/i,
  /^upgrade( plan)?$/i,
  /^\d+\s*\/\s*\d+$/, // "2 / 2" response pagers
];

const SPEAKERS: [RegExp, string][] = [
  [/^you said:?$/i, "USER:"],
  [/^chatgpt said:?$/i, "ASSISTANT:"],
  [/^gemini said:?$/i, "ASSISTANT:"],
  [/^show thinking$/i, ""],
];

export function cleanChat(text: string): { text: string; removed: number } {
  let removed = 0;
  const out: string[] = [];
  let blank = 0;
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (NOISE.some((re) => re.test(line))) {
      removed++;
      continue;
    }
    const sp = SPEAKERS.find(([re]) => re.test(line));
    if (sp) {
      if (sp[1]) out.push(sp[1]);
      continue;
    }
    if (!line) {
      if (++blank > 1) continue; // collapse runs of blank lines
    } else blank = 0;
    out.push(raw.replace(/\s+$/, ""));
  }
  return { text: out.join("\n").trim(), removed };
}
