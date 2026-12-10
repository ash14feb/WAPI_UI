/**
 * Client-side checks mirroring the template-body rules Meta enforces before
 * review. Each rule returns a human-readable message, or null when it passes.
 */

const VAR = /\{\{\d+\}\}/g;
const VAR_ANY = /\{\{\d+\}\}/;

/** Characters Meta/our parser treats as invalid around a variable. */
const IRREGULAR_SPACE = /[\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000\uFEFF]/;

/** Minimum static words required per variable (Meta error 2388293). */
const MIN_STATIC_WORDS_PER_VAR = 3;

/** Characters Meta rejects in text headers (error 2388047/2388072). */
const HEADER_EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

/** Meta's rules for a text HEADER: plain text only. Returns the first violation, or null. */
export function validateHeaderText(text: string): string | null {
  if (!text.trim()) return null;
  if (/[\r\n]/.test(text)) return "Header cannot contain line breaks.";
  if (/[{}]/.test(text)) return "Header cannot contain variables or braces.";
  if (/[*_~`]/.test(text)) return "Header cannot contain formatting characters (*, _, ~, `) — Meta rejects them.";
  if (HEADER_EMOJI.test(text)) return "Header cannot contain emojis — Meta rejects them.";
  return null;
}

export function hasIrregularWhitespace(text: string): boolean {
  return IRREGULAR_SPACE.test(text);
}

function stripVars(line: string): string {
  return line.replace(VAR, "").trim();
}

/** Letters/digits that count as real static text (emoji and punctuation don't). */
function staticWordCount(text: string): number {
  return text
    .replace(VAR, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function validateBodyPlacement(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (hasIrregularWhitespace(text)) {
    return "Body contains non-breaking or irregular spaces. Use normal spaces around variables and text.";
  }

  const badTokens = [
    ...new Set(Array.from(text.matchAll(/\{\{[^{}]*\}\}/g), (m) => m[0]).filter((t) => !/^\{\{\d+\}\}$/.test(t))),
  ];
  if (badTokens.length > 0) {
    return `Invalid variable syntax (${badTokens.slice(0, 3).join(", ")}). Use numbered variables like {{1}} — named variables ({{name}}) and spaces inside the braces are not allowed.`;
  }

  if (/[{}]/.test(text.replace(/\{\{[^{}]*\}\}/g, ""))) {
    return "Body has a stray '{' or '}'. Write each variable exactly as {{1}}, {{2}}, … with double braces.";
  }

  const badNumber = Array.from(text.matchAll(/\{\{(\d+)\}\}/g), (m) => m[1]).find(
    (n) => n === "0" || (n.length > 1 && n.startsWith("0")),
  );
  if (badNumber) {
    return `Variable numbers must start at {{1}} and count up without leading zeros (found {{${badNumber}}}).`;
  }

  const tokens = Array.from(text.matchAll(/\{\{\d+\}\}/g));
  for (let i = 1; i < tokens.length; i++) {
    const between = text.slice((tokens[i - 1].index ?? 0) + tokens[i - 1][0].length, tokens[i].index ?? 0);
    if (!/[\p{L}\p{N}]/u.test(between)) {
      return `Variables ${tokens[i - 1][0]} and ${tokens[i][0]} are next to each other. Add a word between them — spaces or punctuation alone are not enough.`;
    }
  }

  if (/^\{\{\d+\}\}/.test(trimmed)) {
    return "Body cannot start with a variable. Add text before it, e.g. \"Hi {{1}}, ...\".";
  }

  // Trailing punctuation alone ("... {{2}}.") is not enough — real words must follow.
  const lastVar = trimmed.match(/^[\s\S]*\{\{\d+\}\}/);
  if (lastVar) {
    const afterLastVar = trimmed.slice(lastVar[0].length);
    if (!/[\p{L}\p{N}]/u.test(afterLastVar)) {
      return "Body cannot end with a variable (punctuation alone is not enough). Add words after it, e.g. \"... {{2}}. Thank you!\".";
    }
  }

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const onlyVars = VAR_ANY.test(lines[i]) && stripVars(lines[i]) === "";
    if (onlyVars) {
      return `Line ${i + 1} contains only a variable. Each variable needs surrounding text, e.g. "Order: {{3}}".`;
    }
  }

  // Meta only treats letters/digits as "text" next to a variable; formatting
  // marks (* _ ~ `), currency symbols (₹, €) and emoji are valid separators.
  // e.g. "Hi{{1}}" is invalid, but "*{{1}}!*" and "₹{{2}}*" are accepted.
  const dangling = /\{\{\d+\}\}(?=[\p{L}\p{N}])/u;
  const glue = /[\p{L}\p{N}]\{\{\d+\}\}/u;
  if (dangling.test(trimmed) || glue.test(trimmed)) {
    return "Variables must be separated from adjacent text by a space or punctuation, e.g. \"Hi {{1}}, your order…\".";
  }

  return null;
}

export function validateVariableDensity(text: string): string | null {
  const varCount = (text.match(VAR) ?? []).length;
  if (varCount === 0) return null;
  const words = staticWordCount(text);
  const needed = varCount * MIN_STATIC_WORDS_PER_VAR;
  if (words < needed) {
    return `Too many variables for the amount of text: ${varCount} variable(s) need at least ${needed} descriptive words (currently ${words}). Add explanation or reduce variables.`;
  }
  return null;
}

/** First failing rule for a UTILITY/MARKETING body, or null when all pass. */
export function validateTemplateBody(text: string): string | null {
  return validateBodyPlacement(text) ?? validateVariableDensity(text);
}

/** One entry per variable: variable, following character, and whether its spacing is clean. */
export interface VariableDetail {
  variable: string;
  before: string;
  after: string;
  clean: boolean;
}

export function inspectVariables(text: string): VariableDetail[] {
  const out: VariableDetail[] = [];
  for (const m of text.matchAll(VAR)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const before = text[start - 1] ?? "";
    const after = text[end] ?? "";
    const boundaryOk = (ch: string) => ch === "" || !/[\p{L}\p{N}]/u.test(ch);
    out.push({
      variable: m[0],
      before,
      after,
      clean: !IRREGULAR_SPACE.test(before) && !IRREGULAR_SPACE.test(after) && boundaryOk(before) && boundaryOk(after),
    });
  }
  return out;
}
