import { generate, type Generated } from "./llm";
import { systemPrompt, userPrompt, type Mode, type Target } from "./prompt";
import { extractAnchors } from "./anchors";
import { extractStatusTable } from "./statuses";
import { extractFacts, missingFacts, factsSection, extractDecisionLines, missingDecisionLines, decisionsSection } from "./facts";
import { redact } from "./redact";

/**
 * Writes the handoff, then makes sure nothing hard to guess was lost.
 * The model sometimes writes a thin handoff for the same chat. So every exact command, version,
 * migration, file and function name from the chat that the handoff left out is appended,
 * with the chat lines it came from. This needs no extra AI call.
 */
export async function writeHandoff(chat: string, mode: Mode, target: Target): Promise<Generated & { added: number }> {
  const facts = extractFacts(chat);
  const out = await generate(systemPrompt(mode, target), userPrompt(chat, extractAnchors(chat), extractStatusTable(chat), facts));
  let text = out.text.trim();
  if (!text) return { ...out, text, added: 0 };
  const missing = missingFacts(facts, text);
  const decisions = missingDecisionLines(extractDecisionLines(chat), text);
  let extra = factsSection(missing);
  const said = decisionsSection(decisions);
  if (said) extra = extra ? `${extra}\n\n${said}` : `## Exact details from the chat\n${said}`;
  if (extra) {
    const safe = redact(extra).text; // the chat is already cleaned in the browser; this is a second safety net
    // Put it before "Your first move", so the instruction to the next AI stays last.
    const i = text.search(/^##\s+Your first move/m);
    text = i > 0 ? `${text.slice(0, i).trimEnd()}\n\n${safe}\n\n${text.slice(i)}` : `${text}\n\n${safe}`;
    console.log(`Added ${missing.length} exact detail(s) and ${decisions.length} decision line(s) the model left out`);
  }
  return { ...out, text, added: missing.length + decisions.length };
}
