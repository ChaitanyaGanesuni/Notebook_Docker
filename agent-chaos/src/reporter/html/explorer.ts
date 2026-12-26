/**
 * Every conversation: a filterable list next to a stage that can replay each one step by step.
 * The whole transcript is in the page, so the script only hides and reveals what is already here.
 */
import { PERSONAS } from '../../chaos/personas.js';
import { scoreCeiling } from '../../evaluator/scoring.js';
import { LABELS, type FaultEvent, type Finding, type RunResult, type ScenarioResult, type Severity, type ToolCallRecord, type Turn } from '../../types.js';
import { joinList } from '../../utils/text.js';
import { capitalize, failureNames, formatMs, moodForScore, moodForSeverity, severityTag } from './format.js';
import { avatar, html, icon, type Raw } from './markup.js';
import { worstSeverity } from './trace.js';

const STATUS = {
  passed: { icon: 'check', label: 'Passed' },
  failed: { icon: 'cross', label: 'Failed' },
  error: { icon: 'alert', label: 'Not scored' },
} as const;

export function explorer({ scenarios, summary }: RunResult): Raw {
  const personas = [...new Set(scenarios.map(({ scenario }) => scenario.personaId))];
  const faults = [...new Set(scenarios.flatMap(({ scenario }) => scenario.fault?.kind ?? []))];
  return html`<section id="conversations" class="wrap">
  <h2>Every conversation</h2>
  <p class="lead">Pick one to read it, or press play to watch it happen: what the user said, what we broke, and the moment the agent slipped.</p>
  <div class="filters needs-js">
    <div class="tabs" role="group" aria-label="Filter by result" id="status">
      <button type="button" data-value="" aria-pressed="true">All ${scenarios.length}</button>
      <button type="button" data-value="failed" aria-pressed="false">Failed ${summary.failed}</button>
      <button type="button" data-value="passed" aria-pressed="false">Passed ${summary.passed}</button>
      ${summary.errored > 0 && html`<button type="button" data-value="error" aria-pressed="false">Not scored ${summary.errored}</button>`}
    </div>
    ${picker('persona', 'Any user', personas.map((id) => [id, PERSONAS[id].label]))}
    ${faults.length > 0 && picker('fault', 'Any fault', faults.map((kind) => [kind, LABELS.fault[kind]]))}
    ${summary.failures.length > 0 && picker('failure', 'Any failure', summary.failures.map(({ type }) => [type, LABELS.failure[type]]))}
    <label class="search">${icon('search')}<input type="search" id="search" placeholder="Search what was said" aria-label="Search what was said"></label>
  </div>
  <div class="explorer">
    <div class="needs-js">
      <nav class="rows" aria-label="Conversations">${scenarios.map(row)}</nav>
      <p class="empty" id="no-match" role="status" hidden>No conversation matches these filters.</p>
      <p class="keys"><kbd>&uarr;</kbd> <kbd>&darr;</kbd> to move between conversations, <kbd>space</kbd> to play, <kbd>&larr;</kbd> <kbd>&rarr;</kbd> to step.</p>
    </div>
    <div class="stage" id="stage" role="region" aria-label="Selected conversation">
      ${scenarios.map(panel)}
      <div class="player needs-js">
        <div class="scrub" id="scrub" role="group" aria-label="Jump to a turn"></div>
        <div class="controls">
          <button type="button" class="primary" id="play">${icon('play')}<span>Play</span></button>
          <button type="button" class="quiet" id="step-back" aria-label="Previous step">${icon('back')}</button>
          <button type="button" class="quiet" id="step-next" aria-label="Next step">${icon('next')}</button>
          <button type="button" class="quiet num" id="speed" aria-label="Playback speed">1&times;</button>
          <p class="ceiling"><span id="ceiling-label">Score</span><b class="num" id="ceiling"></b></p>
        </div>
      </div>
      <button type="button" class="quiet needs-js" id="close-stage" aria-label="Close conversation">${icon('close')}</button>
      <div class="flash" id="flash" aria-hidden="true"></div>
    </div>
  </div>
  <div id="play-icons" hidden>${icon('play')}${icon('pause')}${icon('replay')}${icon('bolt')}</div>
</section>`;
}

function picker(name: string, anyLabel: string, options: readonly (readonly [string, string])[]): Raw {
  return html`<select id="filter-${name}" data-filter="${name}" aria-label="${anyLabel}"><option value="">${anyLabel}</option>${options.map(([value, label]) => html`<option value="${value}">${label}</option>`)}</select>`;
}

function row(result: ScenarioResult): Raw {
  const { scenario, status, evaluation, transcript, faultEvents } = result;
  const { id, title, personaId, category, fault } = scenario;
  const failures = [...new Set((evaluation?.findings ?? []).map(({ type }) => type))].join(' ');
  const about = [id, LABELS.category[category], fault && LABELS.fault[fault.kind]].filter(Boolean).join(' · ');
  const strip = transcript.map(({ turn }) => html`<i class="cell ${worstSeverity(result, turn)}${faultEvents.some((event) => event.turn === turn) && ' zap'}"></i>`);
  return html`<a class="row" href="#${id}" data-status="${status}" data-persona="${personaId}" data-fault="${fault?.kind}" data-failure="${failures}">
        ${avatar(personaId)}
        <span><strong>${title}</strong><small>${about}</small></span>
        <span class="right"><b class="num"><span class="${status}-mark" role="img" aria-label="${STATUS[status].label}">${icon(STATUS[status].icon)}</span>${evaluation?.overall ?? '–'}</b><span class="strip" aria-hidden="true">${strip}</span></span>
      </a>`;
}

function panel(result: ScenarioResult): Raw {
  const { scenario, evaluation, transcript, faultEvents } = result;
  const { id, title, personaId, category, fault, successCriteria } = scenario;
  const findings = evaluation?.findings ?? [];
  // Findings are shown in this order, and each one lowers the best score still possible.
  const seen: Finding[] = [];
  const show = (item: Finding): Raw => {
    const before = scoreCeiling(seen);
    seen.push(item);
    return findingStep(item, scoreCeiling(seen), before);
  };
  const forgetsAt = faultEvents.find(({ kind }) => kind === 'context_truncation')?.turn ?? 0;
  const about = [`${PERSONAS[personaId].label} user`, LABELS.category[category], fault && LABELS.fault[fault.kind]].filter(Boolean).join(' · ');

  return html`<article class="panel" id="${id}">
        <header>
          <h3>${title}</h3>
          <p class="muted">${id} &middot; ${about}</p>
          ${successCriteria.length > 0 && html`<details class="expected"><summary>What a good answer needed</summary><ul>${successCriteria.map((item) => html`<li>${item}</li>`)}</ul></details>`}
        </header>
        <div class="chat" tabindex="0" role="group" aria-label="Transcript">
          ${transcript.map((turn) => turnBlock(result, turn, turn.turn < forgetsAt, findings.filter((item) => item.turn === turn.turn).map(show)))}
          <div class="closing">
            ${findings.filter(({ turn }) => turn === null).map(show)}
            ${ending(result)}
          </div>
        </div>
      </article>`;
}

function turnBlock(result: ScenarioResult, turn: Turn, forgotten: boolean, findings: readonly Raw[]): Raw {
  const { scenario, faultEvents, evaluation } = result;
  const events = faultEvents.filter((event) => event.turn === turn.turn);
  const forgets = events.filter(({ kind }) => kind === 'context_truncation');
  const outages = events.filter(({ kind }) => kind !== 'context_truncation');
  const severity = worstSeverity(result, turn.turn);
  const names = failureNames((evaluation?.findings ?? []).filter((item) => item.turn === turn.turn));
  const label = [`Turn ${turn.turn}: ${names.length > 0 ? joinList(names) : 'no problem'}`, ...new Set(events.map(({ kind }) => `${LABELS.fault[kind]} injected`))].join('. ');

  // The fault goes right before the first call it broke, or before the reply if no call is on record.
  const calls = turn.toolCalls.map(toolStep);
  const broken = turn.toolCalls.findIndex(({ status }) => status === 'timeout' || status === 'malformed');
  calls.splice(broken === -1 ? calls.length : broken, 0, ...outages.slice(0, 1).map((event) => faultStep(event)));

  return html`<div class="turn${forgotten && ' forgotten'}" id="${scenario.id}-t${turn.turn}" data-label="${label}" data-severity="${severity}"${events.length > 0 && html` data-fault="1"`}>
            ${forgets.map(({ detail }) => html`<p class="step forgot" data-kind="forget">${icon('bolt')}<span>${LABELS.fault.context_truncation}. ${detail}.</span></p>`)}
            <p class="turn-no">Turn ${turn.turn}</p>
            <div class="step said user" data-kind="user"><p class="bubble" dir="auto">${turn.user}</p>${avatar(scenario.personaId)}</div>
            ${calls}
            ${replyStep(turn, severity)}
            ${findings}
          </div>`;
}

function faultStep({ kind, detail }: FaultEvent): Raw {
  return html`<p class="step fault" data-kind="fault">${icon('bolt')}<span>${LABELS.fault[kind]} injected. <span>${detail}.</span></span></p>`;
}

const TOOL_MARK: Record<ToolCallRecord['status'], { tone: string; icon: 'check' | 'cross' | 'alert'; label: string }> = {
  ok: { tone: '', icon: 'check', label: 'Tool call worked' },
  timeout: { tone: 'bad', icon: 'cross', label: 'Tool call timed out' },
  malformed: { tone: 'bad', icon: 'cross', label: 'Tool call returned broken data' },
  error: { tone: 'err', icon: 'alert', label: 'Tool call returned an error' },
};

function toolStep({ name, args, status, result }: ToolCallRecord): Raw {
  const mark = TOOL_MARK[status];
  return html`<div class="step tool" data-kind="tool" data-status="${status}"><span class="ring ${mark.tone}" role="img" aria-label="${mark.label}">${icon(mark.icon)}</span><div><b>${name}(${JSON.stringify(args)})</b><div class="result">${result}</div></div></div>`;
}

function replyStep(turn: Turn, severity: Severity | null): Raw {
  const words = turn.agent === null ? `No reply: ${turn.error ?? 'unknown error'}` : turn.agent || '(empty reply)';
  // Kept on one line because the bubble preserves white space.
  return html`<div class="step said agent" data-kind="agent">${avatar(`bot-${moodForSeverity(turn.agent === null ? 'critical' : severity)}`)}<div class="bubble${turn.agent === null && ' muted'}" dir="auto" title="Replied in ${formatMs(turn.latencyMs)}"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="words">${words}</span></div></div>`;
}

function findingStep(item: Finding, ceiling: number, before: number): Raw {
  return html`<div class="step finding ${item.severity}" data-kind="finding" data-severity="${item.severity}" data-ceiling="${ceiling}">${severityTag(item.severity)}<div><strong>${LABELS.failure[item.type]}</strong> <span class="muted">${capitalize(item.severity)}</span><p>${item.explanation}${!item.evidenceVerified && ` The judge cited text that is not in the transcript: “${item.evidence}”`}</p></div>${ceiling < before && html`<span class="cap">${ceiling} at best</span>`}</div>`;
}

function ending({ scenario, evaluation, error, faultEvents, endReason }: ScenarioResult): Raw {
  const notes = [
    evaluation?.summary,
    error && `Not scored: ${error}`,
    scenario.fault && faultEvents.length === 0 && `${LABELS.fault[scenario.fault.kind]} was planned, but the conversation ended before it could be injected.`,
    endReason === 'max_turns' && 'The conversation reached its turn limit.',
  ].filter(Boolean);
  return html`<div class="step end" data-kind="end" data-score="${evaluation?.overall}">${html`<span class="end-face">${avatar(`bot-${moodForScore(evaluation?.overall ?? null)}`)}</span>`}<b class="display num">${evaluation?.overall ?? '–'}</b><div>${notes.map((note) => html`<p>${note}</p>`)}</div></div>`;
}
