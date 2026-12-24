const AFFIRMATIVE_PHRASES = new Set([
  "yes",
  "y",
  "yep",
  "yeah",
  "yes please",
  "yes confirm",
  "yes go ahead",
  "yes place it",
  "yes place order",
  "yes place the order",
  "yes i confirm",
  "yes confirm it",
  "confirm",
  "confirm order",
  "confirm please",
  "confirmed",
  "go ahead",
  "proceed",
  "place it",
  "place order",
  "place the order",
  "ok confirm",
  "okay confirm",
  "haan",
  "han",
  "ha",
  "haan ji",
  "han ji",
  "haan kar do",
  "ha kar do",
  "haan kardo",
  "ha kardo",
  "han kar do",
  "kar do",
  "kardo",
  "theek hai kar do",
  "thik hai kar do",
  "theek hai order kar do",
  "confirm kar do",
  "confirm kardo",
  "order kar do",
  "order kardo",
  "pakka kar do",
  "book it",
]);

/**
 * Strict check: returns true ONLY when the user's ENTIRE message is a clean
 * standalone affirmative confirmation with NO qualifiers, edits, or questions.
 *
 * Examples:
 * - "yes" -> true
 * - "confirm" -> true
 * - "haan kar do" -> true
 * - "yes but make it 3" -> FALSE (it's an edit!)
 * - "yes?" -> FALSE (it's a question!)
 * - "yes and add a dessert" -> FALSE
 */
export function isStandaloneConfirmation(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return false;
  // Questions are never confirmations
  if (trimmed.includes("?")) return false;

  const normalized = trimmed
    .toLowerCase()
    .replace(/[.!,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return AFFIRMATIVE_PHRASES.has(normalized);
}

export function isExplicitRejection(rawText: string): boolean {
  const normalized = rawText
    .trim()
    .toLowerCase()
    .replace(/[.!,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [
    "no",
    "nope",
    "cancel",
    "cancel it",
    "stop",
    "dont",
    "don't",
    "nahi",
    "mat karo",
    "rehne do",
    "never mind",
  ].includes(normalized);
}
