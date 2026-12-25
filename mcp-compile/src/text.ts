/** Spec descriptions arrive as Markdown, HTML, or both. Reduce them to plain text for an LLM to read. */
export function plain(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Shorten at a sentence end when there is one in the second half, else at a word. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1);
  const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf(".\n"));
  if (sentence > max / 2) return head.slice(0, sentence + 1);
  return head.slice(0, Math.max(head.lastIndexOf(" "), max / 2)).trimEnd() + "…";
}

/** `getPetByID`, `get-pet_by.id` → `get_pet_by_id` */
export function snake(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

const TITLE_NOISE = /\b(the|rest(ful)?|http|web|public|open ?api|swagger|api|apis|v?\d+(\.\d+)*|spec(ification)?|docs?|documentation|reference|collection|sample|service|server|json)\b/gi;

/** "GitHub v3 REST API" → "github". Keeps at most three words so tool names stay short. */
export function slugify(title: string): string {
  // Lowercase first: brand names like GitHub and PayPal are one word.
  const words = snake(title.replace(TITLE_NOISE, " ").toLowerCase()).split("_").filter(Boolean);
  return (words.slice(0, 3).join("_") || snake(title.toLowerCase()).split("_").slice(0, 3).join("_") || "api").slice(0, 24).replace(/_+$/, "");
}
