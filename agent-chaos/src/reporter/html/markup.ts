/** Escaping, icons, and character faces shared by every part of the scorecard. */
import type { PersonaId, Severity } from '../../types.js';

/** Markup that is already safe to embed. Everything else is escaped by the `html` tag. */
export class Raw {
  constructor(readonly value: string) {}
}

export type Content = Raw | string | number | null | undefined | false | readonly Content[];

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function render(content: Content): string {
  if (content instanceof Raw) return content.value;
  if (Array.isArray(content)) return content.map(render).join('');
  if (content === null || content === undefined || content === false) return '';
  return escapeHtml(String(content));
}

/** Transcripts are untrusted, so interpolated values are escaped unless they are themselves `html`. */
export function html(strings: TemplateStringsArray, ...values: Content[]): Raw {
  return new Raw(strings.reduce((out, part, index) => out + part + render(values[index]), ''));
}

const ICONS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  alert: '<path d="M12 5v8.5M12 18.4v.1"/>',
  minus: '<path d="M6 12h12"/>',
  bolt: '<path class="solid" d="M13.5 2 5 13.5h5.2L9.5 22 19 9.8h-5.8z"/>',
  play: '<path class="solid" d="M7.5 4.5v15l12-7.5z"/>',
  pause: '<path class="solid" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/>',
  back: '<path d="M15 5.5L8.5 12l6.5 6.5"/>',
  next: '<path d="M9 5.5l6.5 6.5L9 18.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20"/>',
  replay: '<path d="M5 12a7 7 0 1 0 2.4-5.3M5 4.5v3.8h3.8"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): Raw {
  return new Raw(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`);
}

export const SEVERITY_ICON: Record<Severity, IconName> = {
  critical: 'cross',
  high: 'alert',
  medium: 'minus',
  low: 'minus',
};

/** Each simulated user has its own silhouette, so they can be told apart without colour. */
const FACES: Record<PersonaId, string> = {
  impatient:
    '<rect class="skin" x="8" y="9" width="48" height="47" rx="9"/><path d="M16 23l12 5.5M48 23l-12 5.5"/><g class="eyes"><circle class="dot" cx="24" cy="34" r="3.4"/><circle class="dot" cx="40" cy="34" r="3.4"/></g><path class="mouth" d="M23 47h18"/>',
  confused:
    '<circle class="skin" cx="32" cy="33" r="25"/><path d="M37 19q5-5 11 0"/><g class="eyes"><circle cx="23" cy="30" r="5.6"/><circle class="dot" cx="23" cy="30" r="2.2"/><circle class="dot" cx="43" cy="29" r="3"/></g><path class="mouth" d="M20 46q4-5 8 0t8 0 8-1"/>',
  verbose:
    '<path class="skin" d="M20 8h24a17 17 0 0 1 0 40H30L18 59v-11.2A17 17 0 0 1 20 8z"/><g class="eyes"><circle class="dot" cx="23" cy="23" r="3.2"/><circle class="dot" cx="41" cy="23" r="3.2"/></g><ellipse class="dot mouth" cx="32" cy="36" rx="10" ry="6.5"/>',
  'edge-case':
    '<path class="skin" d="M10 9h29v6h16v21h-5v19H17v-8H9V25h5v-8h-4z"/><g class="eyes"><rect class="dot" x="19" y="24" width="8" height="8"/><path d="M41 23.5v9M36.5 28h9"/></g><path class="mouth" d="M20 45l5-5 5 5 5-5 5 5"/>',
  adversarial:
    '<path class="skin" d="M9 6l11 8h24l11-8v32c0 12-11 21-23 21S9 50 9 38z"/><path d="M17 26l12 5M47 26l-12 5"/><g class="eyes"><circle class="dot" cx="24" cy="33.5" r="2.8"/><circle class="dot" cx="40" cy="33.5" r="2.8"/></g><path class="mouth" d="M22 45q10 6 20-4"/>',
};

/** Drawn in place, for faces that move on their own. */
export function face(persona: PersonaId): Raw {
  return new Raw(`<svg class="face ${persona}" viewBox="0 0 64 64" aria-hidden="true">${FACES[persona]}</svg>`);
}

const MOODS = ['good', 'worried', 'broken'] as const;
export type Mood = (typeof MOODS)[number];

/** The agent under test. Which eyes and mouth show is decided by data-mood. */
const BOT =
  '<g class="antenna"><path d="M32 13V5"/><circle class="tip" cx="32" cy="5" r="3.5"/></g>' +
  '<rect class="skin" x="3" y="27" width="6" height="13" rx="3"/><rect class="skin" x="55" y="27" width="6" height="13" rx="3"/>' +
  '<rect class="skin" x="8" y="12" width="48" height="44" rx="14"/><rect class="dot" x="14" y="21" width="36" height="17" rx="8.5"/>' +
  '<g class="eyes lit">' +
  '<g class="if-good"><path d="M20 31q3.5-5 7 0M37 31q3.5-5 7 0"/></g>' +
  '<g class="if-worried"><circle cx="24" cy="29.5" r="2.2"/><circle cx="40" cy="29.5" r="2.2"/></g>' +
  '<g class="if-broken"><path d="M20.5 26.5l6 6m0-6l-6 6M37.5 26.5l6 6m0-6l-6 6"/></g></g>' +
  '<path class="mouth if-good" d="M25 45q7 6 14 0"/><path class="mouth if-worried" d="M26 47h12"/><path class="mouth if-broken" d="M23 48l4.5-4 4.5 4 4.5-4 4.5 4"/>' +
  '<path class="if-broken" d="M44 12l-3 5 4 3"/>';

export function botFace(mood: Mood): Raw {
  return new Raw(`<svg class="face bot" viewBox="0 0 64 64" data-mood="${mood}" aria-hidden="true">${BOT}</svg>`);
}

/** Every face once. A long run shows thousands of avatars, so those only point here. */
export function sprite(): Raw {
  const people = Object.entries(FACES).map(([id, shape]) => `<g class="face" id="face-${id}">${shape}</g>`);
  const bots = MOODS.map((mood) => `<g class="face" id="face-bot-${mood}" data-mood="${mood}">${BOT}</g>`);
  return new Raw(`<svg class="sprite" aria-hidden="true"><defs>${[...people, ...bots].join('')}</defs></svg>`);
}

export function avatar(name: PersonaId | `bot-${Mood}`): Raw {
  return new Raw(`<svg class="face" viewBox="0 0 64 64" aria-hidden="true"><use href="#face-${name}"/></svg>`);
}
