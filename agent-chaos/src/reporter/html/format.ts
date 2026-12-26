import { PASS_THRESHOLD } from '../../evaluator/scoring.js';
import { LABELS, type Finding, type Severity } from '../../types.js';
import { html, icon, SEVERITY_ICON, type Content, type Mood, type Raw } from './markup.js';

const MAX_LINKS = 6;

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function moodForScore(score: number | null): Mood {
  if (score === null || (score >= 50 && score < PASS_THRESHOLD)) return 'worried';
  return score >= PASS_THRESHOLD ? 'good' : 'broken';
}

export function moodForSeverity(severity: Severity | null): Mood {
  if (severity === 'critical' || severity === 'high') return 'broken';
  return severity === 'medium' ? 'worried' : 'good';
}

export function severityTag(severity: Severity): Raw {
  return html`<span class="tag ${severity}">${icon(SEVERITY_ICON[severity])}</span>`;
}

/** Each failure once, in words, for tooltips and labels. */
export function failureNames(findings: readonly Finding[]): string[] {
  return [...new Set(findings.map(({ type }) => LABELS.failure[type].toLowerCase()))];
}

export function scenarioLinks(ids: readonly string[]): Content {
  const shown = ids.slice(0, MAX_LINKS).map((id, index) => html`${index > 0 && ', '}<a href="#${id}">${id}</a>`);
  return [...shown, ids.length > MAX_LINKS && ` and ${ids.length - MAX_LINKS} more`];
}
