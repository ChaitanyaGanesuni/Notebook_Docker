import { runningScores, severityRank } from '../../evaluator/scoring.js';
import { LABELS, type RunResult, type ScenarioResult, type Severity } from '../../types.js';
import { joinList, plural } from '../../utils/text.js';
import { html, icon, Raw } from './markup.js';

const TURN_WIDTH = 40;
const HEIGHT = 160;
const CENTER = HEIGHT / 2;
/** Burst height is the severity of the worst finding in that turn. */
const AMPLITUDE: Record<Severity, number> = { low: 12, medium: 24, high: 44, critical: 72 };
/** One seismic wave packet: [position within the turn, share of the amplitude]. */
const PACKET: readonly (readonly [number, number])[] = [
  [0.12, 0],
  [0.2, -0.16],
  [0.28, 0.34],
  [0.37, -1],
  [0.47, 0.86],
  [0.56, -0.56],
  [0.65, 0.34],
  [0.74, -0.18],
  [0.82, 0.08],
  [0.88, 0],
];

export function worstSeverity(result: ScenarioResult, turn: number): Severity | null {
  return (result.evaluation?.findings ?? [])
    .filter((finding) => finding.turn === turn)
    .reduce<Severity | null>((worst, { severity }) => (worst === null || severityRank(severity) > severityRank(worst) ? severity : worst), null);
}

/** The whole run on one strip of recorder paper: every turn in order, flat when nothing went wrong. */
export function trace(result: RunResult): Raw {
  const { scenarios } = result;
  const total = Math.max(1, result.summary.turns);
  const running = runningScores(scenarios);
  const percent = (turns: number): string => `${((turns / total) * 100).toFixed(3)}%`;

  const lines: Raw[] = [];
  const bands: Raw[] = [];
  const bolts: Raw[] = [];
  const hits: { at: number; severity: Severity }[] = [];
  const marks: { at: number; score: number | null }[] = [];
  let offset = 0;

  scenarios.forEach((item, index) => {
    const { scenario, transcript, evaluation, status, faultEvents } = item;
    const start = offset;
    for (const { turn } of transcript) {
      const x = offset * TURN_WIDTH;
      const severity = worstSeverity(item, turn);
      if (severity) {
        const points = PACKET.map(([at, share]) => `${(x + at * TURN_WIDTH).toFixed(1)} ${(CENTER + share * AMPLITUDE[severity]).toFixed(1)}`);
        lines.push(html`<path class="burst ${severity}" d="M${x} ${CENTER}L${points.join('L')}L${x + TURN_WIDTH} ${CENTER}"/>`);
        hits.push({ at: (offset + 0.37) / total, severity });
      } else {
        lines.push(html`<path d="M${x} ${CENTER}h${TURN_WIDTH}"/>`);
      }
      if (faultEvents.some((event) => event.turn === turn)) bolts.push(html`<i class="bolt" style="left:${percent(offset + 0.5)}">${icon('bolt')}</i>`);
      offset += 1;
    }
    marks.push({ at: offset / total, score: running[index]! });
    if (transcript.length === 0) return;
    const failures = [...new Set((evaluation?.findings ?? []).map(({ type }) => LABELS.failure[type].toLowerCase()))];
    const outcome = evaluation ? `Scored ${evaluation.overall}${failures.length > 0 ? `: ${joinList(failures)}` : ''}` : 'Not scored';
    bands.push(html`<a class="band ${status}" href="#${scenario.id}" style="left:${percent(start)};width:${percent(offset - start)}" data-tip="${scenario.title}. ${outcome}." aria-label="${scenario.id}, ${scenario.title}. ${outcome}."><span>${scenario.id}</span></a>`);
  });

  return html`<figure class="paper" data-marks="${JSON.stringify(marks)}" data-hits="${JSON.stringify(hits)}" aria-label="Every turn of the run in order. Taller bursts are more severe failures.">
  <div class="paper-scroll"><div class="sheet" style="min-width:${total * (total > 120 ? 10 : 38)}px">
    <div class="ink">
      <svg viewBox="0 0 ${total * TURN_WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>
      ${bolts}
    </div>
    ${bands}
    <div class="pen" aria-hidden="true"></div>
  </div></div>
  <figcaption class="wrap">
    <span>${plural(result.summary.turns, 'turn')}, in order. A taller burst is a more severe failure.</span>
    <span class="key">${icon('bolt')}Fault injected</span>
    <button type="button" class="quiet needs-js" id="replay-run">${icon('replay')}Replay the run</button>
  </figcaption>
</figure>`;
}
