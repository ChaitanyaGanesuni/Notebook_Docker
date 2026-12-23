import type { SourceQuality } from "@/lib/types";

const OFFICIAL = /(^|\.)(gov|edu|mil|int)$|\.(gov|ac|edu|nic|gob|gouv)\.[a-z]{2}$|(^|\.)(who\.int|un\.org|worldbank\.org|imf\.org|oecd\.org|rbi\.org\.in|sebi\.gov\.in|europa\.eu)$/;
const REFERENCE = /(^|\.)(wikipedia\.org|britannica\.com|nature\.com|science\.org|sciencedirect\.com|springer\.com|ieee\.org|acm\.org|arxiv\.org|nih\.gov|jstor\.org|statista\.com|pewresearch\.org)$/;
const NEWS = /(^|\.)(reuters\.com|apnews\.com|bbc\.(com|co\.uk)|ft\.com|wsj\.com|economist\.com|bloomberg\.com|nytimes\.com|theguardian\.com|thehindu\.com|livemint\.com|economictimes\.indiatimes\.com|business-standard\.com|indianexpress\.com|hbr\.org)$/;
const USER_GENERATED = /(^|\.)(reddit\.com|quora\.com|medium\.com|substack\.com|blogspot\.com|wordpress\.com|tumblr\.com|facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|linkedin\.com|pinterest\.com)$/;

/** A transparent heuristic. It judges the kind of source and its age, not whether a claim is true. */
export function assessSource(url: string, publishedAt: string | null, now = new Date()): SourceQuality {
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  let score = 50;
  const reasons: string[] = [];

  if (OFFICIAL.test(host)) {
    score += 35;
    reasons.push("Official or academic site");
  } else if (REFERENCE.test(host)) {
    score += 22;
    reasons.push("Established reference");
  } else if (NEWS.test(host)) {
    score += 20;
    reasons.push("Major news outlet");
  } else if (USER_GENERATED.test(host)) {
    score -= 22;
    reasons.push("Anyone can publish here");
  } else {
    reasons.push("Unrated site");
  }

  if (publishedAt) {
    const years = (now.getTime() - Date.parse(publishedAt)) / (365.25 * 86_400_000);
    if (years <= 1) {
      score += 12;
      reasons.push("Dated within the last year");
    } else if (years <= 3) {
      score += 4;
      reasons.push("One to three years old");
    } else {
      score -= 14;
      reasons.push(`About ${Math.round(years)} years old`);
    }
  } else {
    score -= 8;
    reasons.push("No publication date found");
  }
  if (url.startsWith("http://")) {
    score -= 5;
    reasons.push("Not served over HTTPS");
  }

  score = Math.min(100, Math.max(0, score));
  return { score, tier: score >= 70 ? "strong" : score >= 45 ? "moderate" : "weak", reasons };
}
