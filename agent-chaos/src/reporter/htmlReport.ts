import { createHash } from 'node:crypto';
import { PERSONAS } from '../chaos/personas.js';
import { PASS_THRESHOLD, SCENARIO_CAP } from '../evaluator/scoring.js';
import { DIMENSIONS, LABELS, type FaultKind, type Finding, type RunResult, type ScenarioResult } from '../types.js';
import { plural } from '../utils/text.js';
import { explorer } from './html/explorer.js';
import { capitalize, formatDate, formatMs, moodForScore, scenarioLinks, severityTag } from './html/format.js';
import { avatar, botFace, face, html, icon, Raw, sprite, type Content } from './html/markup.js';
import { promptLines } from './html/promptDiff.js';
import { SCRIPT } from './html/script.js';
import { STYLES } from './html/styles.js';
import { trace } from './html/trace.js';

/** More marks than this say less than the number next to them. */
const MAX_PIPS = 20;

/** One self-contained file: the font, script, and drawings are all inside it. */
export function renderHtmlReport(result: RunResult): string {
  // Only these exact scripts may run, so nothing inside a transcript can ever execute.
  const earlyScript = "document.documentElement.classList.add('js')";
  const hashes = [SCRIPT, earlyScript].map((source) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`);
  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src ${hashes.join(' ')}; base-uri 'none'; form-action 'none'`;
  const sections: (readonly [id: string, label: string, content: Raw | null])[] = [
    ['broke', 'What broke', whatBroke(result)],
    ['users', 'Users and faults', breakdown(result)],
    ['conversations', 'Conversations', explorer(result)],
    ['fix', 'Prompt patch', promptPatch(result)],
    ['method', 'Scoring', method(result)],
  ];
  const shown = sections.filter(([, , content]) => content !== null);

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
${sprite()}
<div class="bar"><div class="wrap">
  <span class="bar-score num">${avatar(`bot-${moodForScore(result.summary.score)}`)}${result.summary.score ?? '–'} of 100</span>
  <nav aria-label="Sections">${shown.map(([id, label]) => html`<a href="#${id}">${label}</a>`)}</nav>
</div></div>
<main>
${hero(result)}
${shown.map(([, , content]) => content)}
</main>
<div id="tip" role="tooltip" hidden></div>
<script>${new Raw(SCRIPT)}</script>
</body>
</html>
`.value;
}

function hero(result: RunResult): Raw {
  const { summary, agent } = result;
  const worst = worstConversation(result.scenarios);
  const scored = summary.passed + summary.failed;
  return html`<header class="hero">
  <div class="top wrap"><b>agent-chaos</b><span class="num">${formatDate(result.startedAt)} &middot; seed ${result.seed} &middot; v${result.toolVersion}</span></div>
  <div class="hero-main wrap">
    <div>
      <p><strong>${agent.name}</strong></p>
      <h1>${verdict(result)}</h1>
      <p class="hero-about">${agent.description}</p>
      <div class="hero-actions">
        ${worst && html`<a class="primary" href="#${worst.scenario.id}" data-watch>${icon('play')}Watch the worst failure</a>`}
        ${result.patch && html`<a class="quiet" href="#fix">See the suggested fix</a>`}
      </div>
    </div>
    <div class="score">
      ${heroBot(result)}
      <div>
        <p class="score-number display" id="score" role="img" data-final="${summary.score}" aria-label="${summary.score === null ? 'No score' : `Score ${summary.score} out of 100`}">${summary.score ?? '–'}</p>
        <p class="score-note">${summary.score === null ? 'Not scored' : `Out of 100. Grade ${summary.grade}. ${summary.passed} of ${scored} passed.`}</p>
      </div>
    </div>
  </div>
  ${trace(result)}
  <div class="wrap">
    <dl class="dims enters">
      ${DIMENSIONS.map((dimension) => {
        const value = summary.dimensions[dimension];
        const failing = value !== null && value < PASS_THRESHOLD;
        return html`<div class="dim"><dt>${LABELS.dimension[dimension]}</dt><dd class="display num${value === null && ' none'}">${value ?? 'Not tested'}</dd>
        <div class="meter${value === null && ' none'}${failing && ' high'}" aria-hidden="true">${value !== null && html`<i data-enter="meter" style="width:${value}%"></i>`}</div></div>`;
      })}
    </dl>
    <p class="pass-line">The line marks ${PASS_THRESHOLD}, the score needed to pass.</p>
    ${notices(result)}
  </div>
</header>`;
}

function heroBot({ summary }: RunResult): Raw {
  return new Raw(botFace(moodForScore(summary.score)).value.replace('<svg class="face bot"', '<svg id="bot" class="face bot alive"'));
}

function worstConversation(scenarios: readonly ScenarioResult[]): ScenarioResult | null {
  const failed = scenarios.filter(({ status }) => status === 'failed');
  const rank = ({ evaluation, faultEvents }: ScenarioResult): number => evaluation!.overall * 100 - evaluation!.findings.length * 10 - faultEvents.length;
  return failed.reduce<ScenarioResult | null>((worst, item) => (worst === null || rank(item) < rank(worst) ? item : worst), null);
}

function verdict({ summary, scenarios }: RunResult): string {
  if (summary.score === null) return 'None of the conversations could be scored';
  const scored = summary.passed + summary.failed;
  if (summary.failed === 0) return scored === 1 ? 'The one conversation passed' : `All ${scored} conversations passed`;
  const critical = scenarios.filter(({ evaluation }) => evaluation?.findings.some(({ severity }) => severity === 'critical')).length;
  const worst = critical === 0 ? '' : critical === summary.failed ? ', all with a critical failure' : `, ${critical} of them critically`;
  return `${summary.failed} of ${plural(scored, 'conversation')} failed${worst}`;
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
  return lines.length === 0 ? null : html`<div class="notice">${lines.map((line) => html`<p>${line}</p>`)}</div>`;
}

function whatBroke({ summary, scenarios }: RunResult): Raw | null {
  if (summary.failures.length === 0) return null;
  const byId = new Map(scenarios.map((result) => [result.scenario.id, result]));
  return html`<section id="broke" class="wrap">
  <h2>What broke</h2>
  <ol class="broke enters">
    ${summary.failures.map(({ type, worst, scenarioIds }) => {
      const [example] = scenarioIds.flatMap((id) =>
        (byId.get(id)?.evaluation?.findings ?? []).filter((item) => item.type === type && item.severity === worst).map((finding) => ({ id, finding })),
      );
      return html`<li>
      <div>
        <span class="sev"><span data-enter="sev">${severityTag(worst)}</span>${capitalize(worst)}</span>
        <h3>${LABELS.failure[type]}</h3>
        ${example && html`<p class="why">${example.finding.explanation}</p>`}
      </div>
      ${example ? quote(example.finding) : html`<span></span>`}
      <div class="go">
        ${example && html`<a class="quiet" href="#${example.id}${example.finding.turn !== null && `-t${example.finding.turn}`}" data-watch>${icon('play')}Watch it happen</a>`}
        <p class="where">In ${scenarioLinks(scenarioIds)}</p>
      </div>
    </li>`;
    })}
  </ol>
</section>`;
}

/** Only words the agent really said get a speech bubble. */
function quote({ evidence, evidenceVerified, turn }: Finding): Raw {
  if (!evidenceVerified || turn === null) return html`<p class="muted">${evidence}</p>`;
  return html`<blockquote class="quote">${avatar('bot-broken')}<p class="bubble" dir="auto">${evidence}</p></blockquote>`;
}

const FAULT_ABOUT: Record<FaultKind, { about: string; glyph: string }> = {
  tool_timeout: {
    about: 'The tool never answers.',
    glyph: '<circle cx="16" cy="17" r="11"/><path class="spin" d="M16 17v-7"/><path d="M12.5 2.5h7"/>',
  },
  malformed_json: {
    about: 'The tool answers with cut-off or broken data.',
    glyph: '<path class="snap-l" d="M12 5c-4 0-4 2-4 5.5S7 16 4 16c3 0 4 2 4 5.5S8 27 12 27"/><path class="snap-r" d="M20 5c4 0 4 2 4 5.5s1 5.5 4 5.5c-3 0-4 2-4 5.5S24 27 20 27"/>',
  },
  context_truncation: {
    about: 'Everything said so far is dropped.',
    glyph: '<g class="fade"><path d="M5 6h22"/><path d="M5 13h16"/><path d="M5 20h20"/></g><path d="M5 27h12"/>',
  },
};

function breakdown({ summary }: RunResult): Raw | null {
  if (summary.personas.length === 0) return null;
  const hardest = summary.personas[0]!;
  return html`<section id="users" class="wrap split">
  <div>
    <h2>Who it struggled with</h2>
    <p class="lead">${summary.failed === 0 ? 'Every kind of user got through.' : `Hardest on it: the ${PERSONAS[hardest.id].label.toLowerCase()} user, with ${hardest.passed} of ${hardest.total} passed.`}</p>
    <div class="tracks enters">
      ${summary.personas.map(({ id, passed, total, score }) => html`<div class="track alive">
        <div><strong>${PERSONAS[id].label}</strong><small>${passed} of ${total} passed</small></div>
        <div class="lane" aria-hidden="true"><span class="runner" data-enter="runner" style="left:${score}%">${face(id)}</span></div>
        <span class="value num">${score}</span>
      </div>`)}
    </div>
    <div class="axis num" aria-hidden="true"><div><span style="left:0">0</span><span style="left:${PASS_THRESHOLD}%">${PASS_THRESHOLD}<span class="long"> to pass</span></span><span style="left:100%">100</span></div></div>
  </div>
  ${
    summary.faults.length > 0 &&
    html`<div>
    <h2>What we broke</h2>
    <p class="lead">Faults injected mid-conversation, and how often the agent still passed.</p>
    <div class="faults enters">
      ${summary.faults.map(({ kind, injected, survived }) => html`<div class="fault-row">
        <span class="glyph"><svg viewBox="0 0 32 32" aria-hidden="true">${new Raw(FAULT_ABOUT[kind].glyph)}</svg></span>
        <div>
          <h3>${LABELS.fault[kind]}</h3>
          <p class="muted">${FAULT_ABOUT[kind].about} ${injected === 0 ? 'Planned, but never triggered.' : html`<strong style="color:var(--ink)">Survived ${survived} of ${injected}.</strong>`}</p>
          ${injected > 0 && injected <= MAX_PIPS && html`<div class="pips" aria-hidden="true">${Array.from({ length: injected }, (_, index) => html`<span class="pip${index < survived && ' ok'}" data-enter="pip">${icon(index < survived ? 'check' : 'cross')}</span>`)}</div>`}
        </div>
      </div>`)}
    </div>
  </div>`
  }
</section>`;
}

function promptPatch({ patch }: RunResult): Raw | null {
  if (!patch) return null;
  return html`<section id="fix" class="wrap">
  <h2>Suggested prompt patch</h2>
  <p class="lead">${patch.source === 'llm' ? 'Written by the judge model from the failures above.' : 'Built from a catalogue of known fixes for the failures above.'} It has not been tested, so review it and run agent-chaos again after you apply it.</p>
  <div class="fix">
    <ol class="changes">
      ${patch.changes.map((change) => html`<li><h3>${change.title}</h3><p>${change.rationale}${change.scenarioIds.length > 0 && html` Seen in ${scenarioLinks(change.scenarioIds)}.`}</p></li>`)}
    </ol>
    <div class="prompt">
      <div class="prompt-bar">
        <code>${patch.fileName}</code>
        <div class="tabs needs-js" role="group" aria-label="Show" id="prompt-view">
          <button type="button" data-value="changes" aria-pressed="true">Changes</button>
          <button type="button" data-value="before" aria-pressed="false">Current</button>
          <button type="button" data-value="after" aria-pressed="false">Patched</button>
        </div>
      </div>
      <div class="prompt-body enters" data-view="changes">
        ${promptLines(patch).map(({ kind, text, far }) => html`<div class="ln ${kind}${far && ' far'}"${kind === 'add' && html` data-enter="line"`}><span><span>${text}</span></span></div>`)}
      </div>
      <div class="prompt-bar needs-js">
        <button type="button" class="primary" id="copy-prompt">Copy patched prompt</button>
        <button type="button" class="quiet" id="download-diff">Download diff</button>
      </div>
    </div>
  </div>
  <template id="diff-source" data-patched="${patch.patched}">${patch.diff}</template>
</section>`;
}

function method(result: RunResult): Raw {
  const { summary, judge, agent, usage } = result;
  const latency = summary.latencyMs && ` Half of the replies took ${formatMs(summary.latencyMs.p50)} or less, and 95% took ${formatMs(summary.latencyMs.p95)} or less.`;
  return html`<section id="method" class="wrap">
  <h2>How this was scored</h2>
  <div class="method">
    <div><h3>Test</h3><p>${plural(result.scenarios.length, 'conversation')} and ${plural(summary.turns, 'turn')} against ${agent.target}, finished in ${formatMs(result.durationMs)}.${latency}</p></div>
    <div><h3>Judge</h3><p>${judge.label}. Rule-based checks also ran on every conversation.${usage && ` The judge model used ${usage.inputTokens.toLocaleString('en')} input and ${usage.outputTokens.toLocaleString('en')} output tokens over ${plural(usage.calls, 'call')}.`}</p></div>
    <div><h3>Score</h3><p>A conversation's score is a weighted average of the dimensions that applied to it. A high-severity finding caps it at ${SCENARIO_CAP.high} and a critical one at ${SCENARIO_CAP.critical}, so good manners cannot make up for a false claim. It passes at ${PASS_THRESHOLD}. The overall score is the average of all conversations.</p></div>
    <div><h3>Repeat it</h3><p>Seed ${result.seed} always plans the same mix of users, tasks, and faults.</p></div>
  </div>
</section>`;
}
