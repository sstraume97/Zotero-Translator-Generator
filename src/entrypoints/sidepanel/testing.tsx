// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Preview and test cases. Both use Zotero's own translation engine (lib/engine.ts)
// where the browser allows it, and the panel's approximate evaluation otherwise.

import { useState } from 'preact/hooks';
import { engine, fetchPage } from '@/lib/engine';
import type { EngineResult, TestOutcome } from '@/lib/engineProtocol';
import type { Evaluation } from '@/lib/evaluate';
import type { TestCase } from '@/lib/generator';
import { t } from '@/lib/i18n';
import type { PageHtml } from '@/lib/messages';
import type { TranslatorSpec } from '@/lib/model';
import { pageReport, parsePage, selectorUses, type PageReport, type SelectorUse } from '@/lib/robustness';
import { itemTypeLabel } from '@/lib/schema';
import { Section } from './components';
import type { Project } from './store';
import { loadInTab } from './tab';

export type EngineState =
  | { status: 'starting' }
  | { status: 'unavailable'; error?: string }
  /** Started; nothing has run yet */
  | { status: 'idle' }
  | { status: 'running'; result?: EngineResult }
  | { status: 'done'; result: EngineResult };

const DEFER_SECONDS = 5;
const ARRAYS = ['itemType', 'creators', 'tags', 'notes', 'seeAlso', 'attachments'];

function ItemTable({ item }: { item: Record<string, any> }) {
  return (
    <table class="preview">
      <tr><th>itemType</th><td>{itemTypeLabel(item.itemType)}</td></tr>
      {Object.entries(item)
        .filter(([k]) => !ARRAYS.includes(k))
        .map(([k, v]) => <tr><th>{k}</th><td>{String(v)}</td></tr>)}
      {(item.creators ?? []).map((c: any) => (
        <tr><th>{c.creatorType}</th><td>{c.fieldMode || c.firstName === undefined ? c.lastName ?? c.name : `${c.lastName}, ${c.firstName}`}</td></tr>
      ))}
      {item.tags?.length > 0 && <tr><th>tags</th><td>{item.tags.map((x: any) => (typeof x === 'string' ? x : x.tag)).join('; ')}</td></tr>}
      {item.notes?.length > 0 && <tr><th>notes</th><td>{item.notes.length}</td></tr>}
      {item.attachments?.length > 0 && (
        <tr>
          <th>attachments</th>
          <td>
            <ul class="plain">
              {item.attachments.map((a: any) => <li title={a.mimeType}>{a.title}</li>)}
            </ul>
          </td>
        </tr>
      )}
    </table>
  );
}

function EngineResultView({ result }: { result: EngineResult }) {
  const list = result.selectItems ? Object.values(result.selectItems) : null;
  return (
    <>
      {!result.targetMatches && <p class="banner warn inline">{t.targetMismatch}</p>}
      {result.error && <p class="banner warn inline">{t.engineError(result.error)}</p>}
      {!result.detected && !result.error && <p class="hint">{t.engineNotDetected}</p>}
      {list && (
        <>
          <p class="hint">{t.engineList(list.length)}</p>
          <ul class="results">
            {list.slice(0, 8).map((title) => <li>{title}</li>)}
            {list.length > 8 && <li>…</li>}
          </ul>
        </>
      )}
      {result.detected && !list && !result.items.length && !result.error && <p class="hint">{t.engineNoItems}</p>}
      {result.items.length > 1 && <p class="hint">{t.engineMore(result.items.length)}</p>}
      {result.items[0] && <ItemTable item={result.items[0]} />}
      {result.log.length > 0 && (
        <details class="log">
          <summary>{t.showLog(result.log.length)}</summary>
          <pre>{result.log.join('\n')}</pre>
        </details>
      )}
    </>
  );
}

export function PreviewSection({ spec, evaluation, engineState }: { spec: TranslatorSpec; evaluation: Evaluation | null; engineState: EngineState }) {
  const approximate = engineState.status === 'unavailable';
  const result = engineState.status === 'done' || engineState.status === 'running' ? engineState.result : undefined;
  return (
    <Section
      title={t.secPreview}
      open
      badge={engineState.status === 'running' || engineState.status === 'starting' ? <span class="count">…</span> : null}
    >
      {approximate ? (
        <>
          {spec.useEM && <p class="hint">{t.emNote}</p>}
          {evaluation?.item && <ItemTable item={evaluation.item} />}
          <p class="hint">{t.previewNote}</p>
        </>
      ) : (
        <>
          <p class="hint">
            {engineState.status === 'starting' ? t.engineStarting : engineState.status === 'running' ? t.engineRunning : t.previewEngine}
          </p>
          {result && (
            <div class={engineState.status === 'running' ? 'stale' : ''}>
              <EngineResultView result={result} />
            </div>
          )}
        </>
      )}
    </Section>
  );
}

// --- test cases ---------------------------------------------------------------------

interface TestRun {
  outcome?: TestOutcome;
  error?: string;
}

interface RunState {
  /** 1-based index of the running test, or null when finished */
  running: number | null;
  results: TestRun[];
  uses: SelectorUse[];
  reports: (PageReport | null)[];
  /** The settings and code the tests ran with, to tell when the results are out of date */
  version: string;
  hasRules: boolean;
}

async function loadPage(test: TestCase): Promise<PageHtml> {
  if (test.defer) return loadInTab(test.url, typeof test.defer === 'number' ? test.defer : DEFER_SECONDS);
  return fetchPage(test.url);
}

function testFromResult(url: string, r: EngineResult, previous?: TestCase): TestCase | null {
  if (!r.detected) return null;
  const items = r.selectItems || r.detected === 'multiple' ? 'multiple' : r.items;
  if (items !== 'multiple' && !items.length) return null;
  return { type: 'web', url, ...(previous?.defer ? { defer: previous.defer } : {}), items: items as TestCase['items'] };
}

const versionOf = (p: Project) => JSON.stringify([p.spec, p.output.mode === 'preserve' ? p.code?.text : '']);

export function TestsSection(props: {
  project: Project;
  tabUrl: string | null;
  evaluation: Evaluation | null;
  engineState: EngineState;
  code: string;
  updateProject: (fn: (p: Project) => void) => void;
  /** Descriptions of the tests that failed, after each run */
  onFailures: (failures: string[]) => void;
}) {
  const { project, tabUrl, evaluation, engineState } = props;
  const [run, setRun] = useState<RunState | null>(null);
  const existing = tabUrl ? project.tests.findIndex((x) => x.url === tabUrl) : -1;
  const engineResult = engineState.status === 'done' ? engineState.result : null;
  const usesEngine = engineState.status !== 'unavailable';

  const capture = () => {
    if (!tabUrl) return;
    const previous = project.tests[existing];
    let test: TestCase | null;
    if (usesEngine) {
      test = engineResult && testFromResult(tabUrl, engineResult, previous);
    } else {
      test = !evaluation?.detected
        ? null
        : evaluation.detected === 'multiple'
          ? { type: 'web', url: tabUrl, items: 'multiple' }
          : { type: 'web', url: tabUrl, items: [structuredClone(evaluation.item)] };
    }
    if (!test) return;
    props.updateProject((p) => {
      const i = p.tests.findIndex((x) => x.url === tabUrl);
      if (i === -1) p.tests.push(test);
      else p.tests[i] = test;
    });
  };
  const canCapture = usesEngine ? !!engineResult && !!testFromResult(tabUrl ?? '', engineResult) : !!evaluation?.detected;

  const runAll = async () => {
    const tests = project.tests;
    const spec = project.spec;
    const uses = selectorUses(spec);
    const state: RunState = { running: 1, results: [], uses, reports: [], version: versionOf(project), hasRules: spec.typeRules.length > 0 };
    setRun({ ...state });
    const available = (await engine().ready).available;
    for (const [i, test] of tests.entries()) {
      state.running = i + 1;
      setRun({ ...state });
      try {
        const page = await loadPage(test);
        state.reports[i] = pageReport(spec, uses, parsePage(page.html, page.url), page.url);
        if (available) {
          const r = await engine().run({ code: props.code, url: page.url, html: page.html, expected: test });
          state.results[i] = { outcome: r.test, error: r.test?.status === 'failure' ? r.error : undefined };
        } else {
          state.results[i] = {};
        }
      } catch (e) {
        state.reports[i] = null;
        state.results[i] = { error: t.testLoadError(String((e as Error).message ?? e)) };
      }
      setRun({ ...state });
    }
    state.running = null;
    setRun({ ...state });
    props.onFailures(
      state.results.flatMap((r, i) =>
        r.outcome?.status === 'failure' || r.error ? [`${tests[i].url}\n${[r.error, r.outcome?.reason, r.outcome?.diff].filter(Boolean).join('\n')}`.slice(0, 8000)] : [],
      ),
    );
  };

  const accept = (i: number, updated: TestCase) => {
    props.updateProject((p) => {
      p.tests[i] = { ...updated, ...(p.tests[i]?.defer ? { defer: p.tests[i].defer } : {}) };
    });
    if (run) {
      const results = [...run.results];
      results[i] = { outcome: { status: 'success' } };
      setRun({ ...run, results });
    }
  };

  const setDefer = (i: number, on: boolean) =>
    props.updateProject((p) => {
      if (on) p.tests[i].defer = true;
      else delete p.tests[i].defer;
    });

  const passed = run?.results.filter((r) => r.outcome?.status === 'success').length ?? 0;
  const stale = run && run.running === null && run.version !== versionOf(project);

  return (
    <Section
      title={t.secTests}
      badge={
        <span class={`count ${run && run.running === null && usesEngine && passed < project.tests.length ? 'zero' : ''}`}>
          {run && run.running === null && usesEngine ? `${passed}/${project.tests.length}` : project.tests.length}
        </span>
      }
    >
      {project.tests.length === 0 && <p class="hint">{t.noTests}</p>}
      <ol class="tests">
        {project.tests.map((test, i) => {
          const result = run?.results[i];
          return (
            <li>
              <div class="test-row">
                <span class="mono url" title={test.url}>{test.url}</span>
                <span class="hint">{test.items === 'multiple' ? t.testMultiple : t.testItems(test.items.length)}</span>
                <button type="button" class="icon" title={t.remove} onClick={() => props.updateProject((p) => { p.tests.splice(i, 1); })}>×</button>
              </div>
              <label class="check small" title={t.deferHint}>
                <input type="checkbox" checked={!!test.defer} onChange={(e) => setDefer(i, (e.target as HTMLInputElement).checked)} />
                {t.deferTest}
              </label>
              {run?.running === i + 1 && <p class="hint">{t.runningTest(i + 1, project.tests.length)}</p>}
              {result && <TestResultView result={result} onAccept={(u) => accept(i, u)} />}
            </li>
          );
        })}
      </ol>
      <div class="buttons">
        <button type="button" disabled={!canCapture} onClick={capture}>
          {existing === -1 ? t.addTest : t.updateTest}
        </button>
        <button type="button" disabled={!project.tests.length || (run?.running ?? null) !== null} onClick={runAll}>
          {t.runTests}
        </button>
      </div>
      {run && run.running === null && usesEngine && <p class="hint">{t.testsSummary(passed, project.tests.length)}</p>}
      {stale && <p class="banner warn inline">{t.testsStale}</p>}
      {!usesEngine && project.spec.useEM && <p class="hint">{t.testNoteEM}</p>}
      {!usesEngine && run && <p class="hint">{t.testsNeedEngine}</p>}
      <p class="hint">{t.testsStatic}</p>
      {run && run.uses.length > 0 && run.reports.some(Boolean) && <RobustnessTable run={run} />}
    </Section>
  );
}

function TestResultView({ result, onAccept }: { result: TestRun; onAccept: (updated: TestCase) => void }) {
  const o = result.outcome;
  if (!o) return result.error ? <p class="test-result fail">{result.error}</p> : null;
  if (o.status === 'success') return <p class="test-result ok">✓ {t.testOk}</p>;
  return (
    <div class="test-result fail">
      <p>✗ {t.testReason(o.reason ?? '')}{result.error && o.reason !== result.error ? ` – ${result.error}` : ''}</p>
      {o.diff && (
        <details>
          <summary>{t.showDiff}</summary>
          <pre class="diff">
            {o.diff.split('\n').map((line) => (
              <span class={line.startsWith('-') ? 'del' : line.startsWith('+') ? 'ins' : ''}>{line}{'\n'}</span>
            ))}
          </pre>
        </details>
      )}
      {o.updated && (
        <button type="button" class="small" onClick={() => onAccept(o.updated!)}>{t.acceptResult}</button>
      )}
    </div>
  );
}

function RobustnessTable({ run }: { run: RunState }) {
  const cell = (n: number | null | undefined, use: SelectorUse) => {
    if (n === undefined) return <td class="na">–</td>;
    if (n === null) return <td class="zero">{t.invalidSelector}</td>;
    return <td class={n === 0 ? 'zero' : n > 1 && use.expect === 'one' ? 'many' : ''}>{n}</td>;
  };
  return (
    <details class="robust" open>
      <summary>{t.robustTitle}</summary>
      <p class="hint">{t.robustHint}</p>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th />
              {run.reports.map((_, i) => <th>{i + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {run.hasRules && (
              <tr>
                <th>{t.robustRule}</th>
                {run.reports.map((r) => <td>{!r ? '' : r.rule === null ? t.robustNone : r.rule || t.robustDefault}</td>)}
              </tr>
            )}
            {run.uses.map((use, u) => (
              <tr>
                <th title={use.selector}>
                  {use.label}
                  <span class="mono sel">{use.selector}</span>
                </th>
                {run.reports.map((r) => (r ? cell(r.counts[u], use) : <td />))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
