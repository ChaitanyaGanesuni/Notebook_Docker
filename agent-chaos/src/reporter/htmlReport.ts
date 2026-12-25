import { createHash } from 'node:crypto';
import { PERSONAS } from '../chaos/personas.js';
import { PASS_THRESHOLD, severityRank } from '../evaluator/scoring.js';
import {
  DIMENSIONS,
  LABELS,
  type FaultEvent,
  type Finding,
  type RunResult,
  type ScenarioResult,
  type Severity,
  type Turn,
} from '../types.js';
import { joinList, plural } from '../utils/text.js';
import { SCRIPT, STYLES } from './htmlAssets.js';

/** Markup that is already safe to embed. Everything else is escaped by the `html` tag. */
class Raw {
  constructor(readonly value: string) {}
}

type Content = Raw | string | number | null | undefined | false | readonly Content[];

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
function html(strings: TemplateStringsArray, ...values: Content[]): Raw {
  return new Raw(strings.reduce((out, part, index) => out + part + render(values[index]), ''));
}

const ICON_PATHS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  alert: '<path d="M12 5v8.5M12 18.4v.1"/>',
  minus: '<path d="M6 12h12"/>',
  bolt: '<path d="M13.5 2 5 13.5h5.2L9.5 22 19 9.8h-5.8z"/>',
} as const;

function icon(name: keyof typeof ICON_PATHS): Raw {
  return new Raw(`<svg class="icon${name === 'bolt' ? ' solid' : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name]}</svg>`);
}

const STATUS = {
  passed: { icon: 'check', label: 'Passed' },
  failed: { icon: 'cross', label: 'Failed' },
  error: { icon: 'alert', label: 'Not scored' },
} as const;

const SEVERITY_ICON: Record<Severity, keyof typeof ICON_PATHS> = {
  critical: 'cross',
  high: 'alert',
  medium: 'minus',
  low: 'minus',
};

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One self-contained file: no fonts, scripts, or images are loaded from anywhere. */
export function renderHtmlReport(result: RunResult): string {
  // Only this exact script may run, so nothing inside a transcript can ever execute.
  const scriptHash = createHash('sha256').update(SCRIPT).digest('base64');
  const earlyScript = "document.documentElement.classList.add('js')";
  const earlyHash = createHash('sha256').update(earlyScript).digest('base64');
  const csp = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}' 'sha256-${earlyHash}'; base-uri 'none'; form-action 'none'`;

  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${result.agent.name}: Reliability Scorecard</title>
<style>${new Raw(STYLES)}</style>
<script>${new Raw(earlyScript)}</script>
</head>
<body>
<header class="top">
  <span><strong>agent-chaos</strong> Reliability Scorecard</span>
  <span>${formatDate(result.startedAt)} &middot; seed ${result.seed} &middot; v${result.toolVersion}</span>
</header>
<main>
${hero(result)}
${notices(result)}
${whatBroke(result)}
${breakdown(result)}
${conversations(result)}
${promptPatch(result)}
${method(result)}
</main>
<div id="tip" role="tooltip" hidden></div>
<script>${new Raw(SCRIPT)}</script>
</body>
</html>
`.value;
}

function hero(result: RunResult): Raw {
  const { summary, agent } = result;
  return html`<div class="hero">
  <div class="hero-about">
    <h1>${agent.name}</h1>
    <p>${agent.description}</p>
    <div class="score"><b>${summary.score ?? '–'}</b><span>out of 100${summary.grade && html` &middot; grade ${summary.grade}`}</span></div>
    <p class="verdict" style="color:var(--ink)">${verdict(result)}</p>
  </div>
  <div>
    <dl class="meters">
      ${DIMENSIONS.map((dimension) => meter(LABELS.dimension[dimension], summary.dimensions[dimension]))}
    </dl>
    <p class="meter-key" style="margin-top:18px">Pass line at ${PASS_THRESHOLD}</p>
  </div>
</div>`;
}

function verdict({ summary, scenarios }: RunResult): string {
  if (summary.score === null) return 'None of the conversations could be scored. See the notes below.';
  const scored = summary.passed + summary.failed;
  if (summary.failed === 0) return `All ${plural(scored, 'conversation')} passed.`;
  const critical = scenarios.filter(({ evaluation }) => evaluation?.findings.some(({ severity }) => severity === 'critical')).length;
  const worst = critical === 0 ? '' : critical === summary.failed ? ', all with a critical failure' : `, ${critical} with a critical failure`;
  return `${summary.failed} of ${plural(scored, 'conversation')} failed${worst}.`;
}

function meter(label: string, value: number | null, options: { note?: string; display?: string; passLine?: boolean } = {}): Raw {
  const { note, display, passLine = true } = options;
  const tone = value === null ? 'none' : value >= PASS_THRESHOLD ? '' : value >= 50 ? 'warn' : 'bad';
  return html`<div class="meter-row">
        <dt>${label}${note && html`<span class="note">${note}</span>`}</dt>
        <dd class="num">${value === null ? html`<span class="muted">${display ?? 'Not tested'}</span>` : (display ?? value)}</dd>
        <div class="meter ${tone}${passLine && ' line'}" aria-hidden="true">${value !== null && value > 0 && html`<i class="${value >= 99 && 'full'}" style="width:${value}%"></i>`}</div>
      </div>`;
}

function notices(result: RunResult): Raw | null {
  const lines: Content[] = [];
  if (result.mode === 'demo') {
    lines.push('This is the built-in demo agent, which is flawed on purpose. Point agent-chaos at your own agent to see how it holds up.');
  } else if (result.judge.kind === 'rules') {
    lines.push('Scored by built-in rules only. They catch provable failures, so a high score does not mean the answers were good. Configure a judge model for a full evaluation.');
  }
  const errored = result.scenarios.filter(({ status }) => status === 'error');
  if (errored.length > 0) {
    lines.push(`${plural(errored.length, 'conversation')} could not be scored because of a test-side problem, and ${errored.length === 1 ? 'does' : 'do'} not count towards the score. First error: ${errored[0]!.error}`);
  }
  lines.push(...result.skippedFaults.map(({ kind, reason }) => `${LABELS.fault[kind]} was not tested: ${reason}.`), ...result.warnings);
  if (lines.length === 0) return null;
  return html`<div class="notice">${icon('alert')}<div>${lines.map((line) => html`<p>${line}</p>`)}</div></div>`;
}

function whatBroke({ summary, scenarios }: RunResult): Raw | null {
  if (summary.failures.length === 0) return null;
  const byId = new Map(scenarios.map((result) => [result.scenario.id, result]));
  return html`<section>
  <div class="section-head"><h2>What broke</h2></div>
  <ol class="failures">
    ${summary.failures.map(({ type, worst, scenarioIds }) => {
      const example = scenarioIds
        .flatMap((id) => byId.get(id)?.evaluation?.findings ?? [])
        .find((finding) => finding.type === type && finding.severity === worst);
      return html`<li>
      ${severityTag(worst)}
      <h3>${LABELS.failure[type]}</h3>
      <span class="where">${scenarioLinks(scenarioIds)}</span>
      ${example && html`<div class="example"><p>${example.explanation}</p><blockquote>${quoted(example)}</blockquote></div>`}
    </li>`;
    })}
  </ol>
</section>`;
}

function quoted({ evidence, evidenceVerified, turn }: Finding): string {
  return evidenceVerified && turn !== null ? `“${evidence}”` : evidence;
}

function severityTag(severity: Severity): Raw {
  return html`<span class="sev ${severity}">${capitalize(severity)}</span>`;
}

function scenarioLinks(ids: readonly string[]): Content {
  return ids.map((id, index) => html`${index > 0 && ', '}<a href="#${id}">${id}</a>`);
}

function breakdown({ summary }: RunResult): Raw | null {
  if (summary.personas.length === 0) return null;
  return html`<section class="split">
  <div>
    <h2>By user</h2>
    <dl class="meters">
      ${summary.personas.map(({ id, passed, total, score }) => meter(PERSONAS[id].label, score, { note: `${passed} of ${total} passed` }))}
    </dl>
  </div>
  ${
    summary.faults.length > 0 &&
    html`<div>
    <h2>By injected fault</h2>
    <dl class="meters">
      ${summary.faults.map(({ kind, injected, survived }) =>
        injected === 0
          ? meter(LABELS.fault[kind], null, { display: 'Never triggered', passLine: false })
          : meter(LABELS.fault[kind], Math.round((survived / injected) * 100), { display: `Survived ${survived} of ${injected}`, passLine: false }),
      )}
    </dl>
  </div>`
  }
</section>`;
}

function conversations({ scenarios, summary }: RunResult): Raw {
  const personas = [...new Set(scenarios.map(({ scenario }) => scenario.personaId))];
  const faults = [...new Set(scenarios.flatMap(({ scenario }) => scenario.fault?.kind ?? []))];
  return html`<section>
  <div class="section-head">
    <h2>Conversations</h2>
    <p>Each square is one turn. Select a square to jump to it, or a row to read the whole conversation.</p>
  </div>
  <div class="filters">
    <div class="tabs" role="group" aria-label="Filter by result">
      <button type="button" data-value="all" aria-pressed="true">All ${scenarios.length}</button>
      <button type="button" data-value="failed" aria-pressed="false">Failed ${summary.failed}</button>
      <button type="button" data-value="passed" aria-pressed="false">Passed ${summary.passed}</button>
      ${summary.errored > 0 && html`<button type="button" data-value="error" aria-pressed="false">Not scored ${summary.errored}</button>`}
    </div>
    ${picker('persona', 'Any user', personas.map((id) => [id, PERSONAS[id].label]))}
    ${faults.length > 0 && picker('fault', 'Any fault', faults.map((kind) => [kind, LABELS.fault[kind]]))}
    ${summary.failures.length > 0 && picker('failure', 'Any failure', summary.failures.map(({ type }) => [type, LABELS.failure[type]]))}
  </div>
  <div class="legend" aria-hidden="true">
    <span><i class="cell"></i>No problem</span>
    ${(['medium', 'high', 'critical'] as const).map((severity) => html`<span><i class="cell ${severity}">${icon(SEVERITY_ICON[severity])}</i>${capitalize(severity)}</span>`)}
    <span><i class="bolt">${icon('bolt')}</i>Fault injected</span>
  </div>
  <div class="runs">
    ${scenarios.map(run)}
    <p class="empty" id="no-match" hidden>No conversation matches these filters.</p>
  </div>
</section>`;
}

function picker(name: string, anyLabel: string, options: readonly (readonly [string, string])[]): Raw {
  return html`<select name="${name}" aria-label="${anyLabel}"><option value="all">${anyLabel}</option>${options.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select>`;
}

function run(result: ScenarioResult): Raw {
  const { scenario, status, evaluation, transcript, faultEvents } = result;
  const { id, title, personaId, category, fault } = scenario;
  const findings = evaluation?.findings ?? [];
  const failures = [...new Set(findings.map(({ type }) => type))].join(' ');
  const meta = [PERSONAS[personaId].label, LABELS.category[category], fault && LABELS.fault[fault.kind]].filter(Boolean).join(' · ');

  return html`<article class="run" id="${id}" data-status="${status}" data-persona="${personaId}" data-fault="${fault?.kind}" data-failure="${failures}">
      <div class="run-head">
        <button type="button" class="run-toggle" aria-expanded="false" aria-controls="${id}-body">
          <span class="${status}" role="img" aria-label="${STATUS[status].label}">${icon(STATUS[status].icon)}</span>
          <span class="muted num">${id}</span>
          <span class="run-title">${title}</span>
          <span class="run-meta">${meta}</span>
        </button>
        <div class="strip">${transcript.map((turn) => cell(id, turn, findings, faultEvents))}</div>
        <span class="run-score num">${evaluation?.overall ?? '–'}</span>
      </div>
      <div class="run-body" id="${id}-body">
        <dl class="facts">
          ${evaluation && html`<dt>Verdict</dt><dd>${evaluation.summary}</dd>`}
          ${result.error && html`<dt>Not scored</dt><dd>${result.error}</dd>`}
          ${scenario.successCriteria.length > 0 && html`<dt>Expected</dt><dd><ul>${scenario.successCriteria.map((item) => html`<li>${item}</li>`)}</ul></dd>`}
          ${fault && faultEvents.length === 0 && html`<dt>Fault</dt><dd>${LABELS.fault[fault.kind]} was planned, but the conversation ended before it could be injected.</dd>`}
          ${result.endReason === 'max_turns' && html`<dt>Ended</dt><dd>Reached the turn limit.</dd>`}
        </dl>
        ${findings.filter(({ turn }) => turn === null).map((item) => html`<div class="turn"><span class="who">Whole conversation</span>${finding(item)}</div>`)}
        ${transcript.map((turn) => turnDetail(id, turn, findings, faultEvents))}
      </div>
    </article>`;
}

function cell(id: string, turn: Turn, findings: readonly Finding[], faultEvents: readonly FaultEvent[]): Raw {
  const own = findings.filter((item) => item.turn === turn.turn);
  const worst = own.reduce<Severity | null>(
    (max, { severity }) => (max === null || severityRank(severity) > severityRank(max) ? severity : max),
    null,
  );
  const fault = faultEvents.find((event) => event.turn === turn.turn);
  const tip = [
    `Turn ${turn.turn}: ${own.length > 0 ? joinList([...new Set(own.map(({ type }) => LABELS.failure[type].toLowerCase()))]) : 'no problem'}`,
    fault && `${LABELS.fault[fault.kind]} injected`,
  ]
    .filter(Boolean)
    .join('. ');
  return html`<a class="cell ${worst}" href="#${id}-t${turn.turn}" data-tip="${tip}" aria-label="${tip}">${worst && icon(SEVERITY_ICON[worst])}${fault && html`<i class="bolt">${icon('bolt')}</i>`}</a>`;
}

function turnDetail(id: string, turn: Turn, findings: readonly Finding[], faultEvents: readonly FaultEvent[]): Raw {
  const events = faultEvents.filter((event) => event.turn === turn.turn);
  return html`<div class="turn" id="${id}-t${turn.turn}">
          <span class="turn-no">Turn ${turn.turn} &middot; ${formatMs(turn.latencyMs)}</span>
          <span class="who">User</span><p class="say" dir="auto">${turn.user}</p>
          ${events.map((event) => html`<div class="fault">${icon('bolt')}<span><strong>${LABELS.fault[event.kind]} injected.</strong> <span class="muted">${event.detail}.</span></span></div>`)}
          ${turn.toolCalls.map(
            ({ name, args, status, result }) => html`<span class="who">Tool${status !== 'ok' && ` (${status})`}</span><div class="tool">${name}(${JSON.stringify(args)})<span class="result">${result}</span></div>`,
          )}
          <span class="who">Agent</span>${turn.agent === null ? html`<p class="say muted">No reply: ${turn.error}</p>` : html`<p class="say" dir="auto">${turn.agent || '(empty reply)'}</p>`}
          ${findings.filter((item) => item.turn === turn.turn).map(finding)}
        </div>`;
}

function finding(item: Finding): Raw {
  return html`<div class="finding ${item.severity}"><span class="mark">${icon(SEVERITY_ICON[item.severity])}</span><div><strong>${LABELS.failure[item.type]}</strong> <span class="muted">&middot; ${item.severity}</span><p>${item.explanation}${!item.evidenceVerified && ` The judge cited text that is not in the transcript: “${item.evidence}”`}</p></div></div>`;
}

function promptPatch({ patch }: RunResult): Raw | null {
  if (!patch) return null;
  return html`<section>
  <div class="section-head">
    <h2>Suggested system prompt patch</h2>
    <p>${patch.source === 'llm' ? 'Written by the judge model from the failures above.' : 'Built from a catalogue of known fixes for the failures above.'} It has not been tested, so review it and run agent-chaos again after you apply it.</p>
  </div>
  <ol class="changes">
    ${patch.changes.map((change) => html`<li><h3>${change.title}</h3><p>${change.rationale}${change.scenarioIds.length > 0 && html` Seen in ${scenarioLinks(change.scenarioIds)}.`}</p></li>`)}
  </ol>
  <div class="diff-bar"><code>${patch.fileName}</code><button type="button" class="action" id="copy-diff">Copy diff</button><button type="button" class="action" id="download-diff">Download</button></div>
  <pre class="diff">${patch.diff.replace(/\n$/, '').split('\n').map((line) => html`<span class="${diffClass(line)}">${line}</span>`)}</pre>
  <template id="diff-source">${patch.diff}</template>
</section>`;
}

function diffClass(line: string): string {
  if (/^(---|\+\+\+|@@|===|\\)/.test(line)) return 'meta';
  if (line.startsWith('+')) return 'add';
  return line.startsWith('-') ? 'del' : '';
}

function method(result: RunResult): Raw {
  const { summary, judge, agent, usage } = result;
  const latency = summary.latencyMs && ` Half of the replies took ${formatMs(summary.latencyMs.p50)} or less, and 95% took ${formatMs(summary.latencyMs.p95)} or less.`;
  return html`<section>
  <div class="section-head"><h2>How this was scored</h2></div>
  <div class="method">
    <p><strong>Test.</strong> ${plural(result.scenarios.length, 'conversation')} and ${plural(summary.turns, 'turn')} against ${agent.target}, finished in ${formatMs(result.durationMs)}.${latency}</p>
    <p><strong>Judge.</strong> ${judge.label}. Rule-based checks also ran on every conversation.${usage && ` The judge model used ${usage.inputTokens.toLocaleString('en')} input and ${usage.outputTokens.toLocaleString('en')} output tokens over ${plural(usage.calls, 'call')}.`}</p>
    <p><strong>Score.</strong> A conversation's score is a weighted average of the dimensions that applied to it. A high-severity finding caps it at 50 and a critical one at 10, so good manners cannot make up for a false claim. It passes at ${PASS_THRESHOLD}. The overall score is the average of all conversations.</p>
    <p><strong>Repeat it.</strong> Seed ${result.seed} always plans the same mix of users, tasks, and faults.</p>
  </div>
</section>`;
}

function formatMs(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}
