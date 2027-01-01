// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Evaluation } from '@/lib/evaluate';
import { fileName, invalidPatterns, variantsOf } from '@/lib/generator';
import { describeWarnings, t, type LanguageChoice } from '@/lib/i18n';
import { importTranslator } from '@/lib/importer';
import type { PageInfo, PickMode, PickedElement } from '@/lib/messages';
import { escapeRegex, newSpec, uid, uuid, type TranslatorSpec } from '@/lib/model';
import { creatorTypesFor, fieldsFor, itemTypeLabel } from '@/lib/schema';
import { buildGeneratedFile, buildPreservedFile, codeBody, parseTranslatorFile } from '@/lib/translatorFile';
import { asParsed, changeSettings, codeFromSettings, openCode, readCode } from '@/lib/codeProject';
import { lineOf } from '@/lib/codeLinks';
import { ClaudeSection, type ClaudeContext, type ClaudeQuestion } from './ClaudeSection';
import { CodeEditor, type EditorTarget } from './CodeEditor';
import { CodeContext, CustomCode, type CodeApi } from './custom';
import { Section, Field, SelectorInput, Alternatives } from './components';
import { allFieldsFor, CreatorsSection, FieldsSection } from './mapping';
import { AttachmentsSection, NotesSection, TagsSection } from './files';
import { applyLanguage } from './language';
import { ItemTypeControls } from './rules';
import { OpenDialog } from './OpenDialog';
import { activeTab, cancelPick, ensureContent, evaluateSpec, pageHtml, pageInfo, pick } from './tab';
import { PreviewSection, TestsSection, type EngineState } from './testing';
import { engine } from '@/lib/engine';
import type { EngineResult } from '@/lib/engineProtocol';
import {
  currentProjectId,
  deleteProject,
  getCreatorName,
  loadProjects,
  renameProject,
  saveProject,
  setCreatorName,
  setLanguageChoice,
  type Project,
} from './store';

const REPO_URL = 'https://github.com/sstraume97/Zotero-Translator-Generator';

interface TabState {
  id: number;
  url: string;
}

export interface PickApi {
  picking: string | null;
  lastPick: Record<string, PickedElement>;
  start: (key: string, mode: PickMode, apply: (p: PickedElement) => void) => void;
}

function blankProject(url: string, creator: string): Project {
  return { spec: newSpec(url, creator), tests: [], output: { mode: 'generate', embedSpec: true }, updatedAt: Date.now() };
}

/** `/rapporter/veileder-om-autisme` → `/rapporter/[^/?#]+` */
function suggestUrlPattern(url: string): string {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    if (!segments.length) return '';
    const last = segments.pop()!;
    const lastPattern = /^\d+$/.test(last) ? '\\d+' : '[^/?#]+';
    return `/${[...segments.map(escapeRegex), lastPattern].join('/')}`;
  } catch {
    return '';
  }
}

export function App({ initialLanguage }: { initialLanguage: LanguageChoice }) {
  const [language, setLanguage] = useState(initialLanguage);
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<TabState | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [canRun, setCanRun] = useState(true);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [lastPick, setLastPick] = useState<Record<string, PickedElement>>({});
  const [dialog, setDialog] = useState<'open' | 'projects' | null>(null);
  const [pageVersion, setPageVersion] = useState(0);
  /** Why the last change in the settings was not made in the code */
  const [refusal, setRefusal] = useState<string | null>(null);
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const [question, setQuestion] = useState<ClaudeQuestion | null>(null);
  /** The code before Claude's last change, and after it */
  const [undo, setUndo] = useState<{ before: string; after: string } | null>(null);
  const [failedTests, setFailedTests] = useState<string[]>([]);
  const [engineState, setEngineState] = useState<EngineState>({ status: 'starting' });
  const saveTimer = useRef<number | undefined>(undefined);
  // Updates can arrive after an await (element picking), so read the latest project from a ref
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;

  const chooseLanguage = (choice: LanguageChoice) => {
    applyLanguage(choice);
    setLanguage(choice);
    setRefusal(null);
    void setLanguageChoice(choice);
  };

  // --- project state -------------------------------------------------------

  const commit = (p: Project) => {
    projectRef.current = p;
    setProject(p);
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveProject(p), 400);
  };

  const updateSpec = (fn: (s: TranslatorSpec) => void) => {
    const current = projectRef.current;
    if (!current) return;
    const spec = structuredClone(current.spec);
    fn(spec);
    if (current.output.mode === 'preserve' && current.code) {
      const r = changeSettings(current.code, current.spec, spec);
      if (!r.ok) return setRefusal(t.refused[r.reason]);
      setRefusal(null);
      return commit({ ...current, spec, code: r.code });
    }
    commit({ ...current, spec });
  };

  /** New code, typed or suggested. Code made from the settings is edited directly from then on. */
  const setCodeText = (text: string) => {
    const current = projectRef.current;
    if (!current) return;
    const base = current.output.mode === 'preserve' && current.code ? current.code : codeFromSettings(current.spec).code;
    const { spec, code } = readCode({ ...base, text }, current.spec, base.info);
    setRefusal(null);
    commit({ ...current, spec, code, output: { ...current.output, mode: 'preserve' } });
  };

  const setMode = (mode: Project['output']['mode']) => {
    const current = projectRef.current;
    if (!current || current.output.mode === mode) return;
    setRefusal(null);
    const output = { ...current.output, mode };
    if (mode === 'generate') {
      if (current.code?.info.blocks.length && !confirm(t.confirmGenerate)) return;
      return commit({ ...current, output });
    }
    if (!current.code) return;
    const read = readCode(current.code, current.spec);
    if (withoutIds(read.spec) !== withoutIds(current.spec) && !confirm(t.confirmEditCode)) return;
    commit({ ...current, ...read, output });
  };

  const editGenerated = () => {
    const current = projectRef.current;
    if (!current || (current.code && !confirm(t.confirmReplaceCode))) return;
    commit({ ...current, ...codeFromSettings(current.spec), output: { ...current.output, mode: 'preserve' } });
  };

  const updateProject = (fn: (p: Project) => void) => {
    const current = projectRef.current;
    if (!current) return;
    const p = structuredClone(current);
    fn(p);
    commit(p);
  };

  useEffect(() => {
    (async () => {
      const [projects, id, current, creator] = await Promise.all([loadProjects(), currentProjectId(), activeTab(), getCreatorName()]);
      setProject((id && projects[id]) || blankProject(current?.url ?? '', creator));
    })();
  }, []);

  // --- active tab tracking -------------------------------------------------

  const refreshTab = async () => {
    const current = await activeTab();
    if (!current?.id || !current.url) return;
    setTab({ id: current.id, url: current.url });
    const ok = await ensureContent(current.id);
    setCanRun(ok);
    setPage(ok ? await pageInfo(current.id) : null);
    setPageVersion((v) => v + 1);
  };

  useEffect(() => {
    refreshTab();
    const onActivated = () => refreshTab();
    const onUpdated = (_id: number, info: { status?: string; url?: string }, updated: { active?: boolean }) => {
      if (updated.active && (info.status === 'complete' || info.url)) refreshTab();
    };
    browser.tabs.onActivated.addListener(onActivated);
    browser.tabs.onUpdated.addListener(onUpdated);
    return () => {
      browser.tabs.onActivated.removeListener(onActivated);
      browser.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);

  // --- live evaluation -----------------------------------------------------

  const directCode = project?.output.mode === 'preserve' ? project.code : undefined;
  // The code can give more types than the settings show
  const codeTypes = directCode?.info.types.join();
  const allFields = useMemo(
    () => (project ? [...new Set([...allFieldsFor(project.spec, fieldsFor), ...(codeTypes ? codeTypes.split(',').flatMap(fieldsFor) : [])])] : []),
    [project?.spec.itemType, project?.spec.typeRules, codeTypes],
  );
  const creatorTypes = useMemo(
    () => (project ? [...new Set([...variantsOf(project.spec).map((v) => v.itemType), ...(codeTypes ? codeTypes.split(',') : [])].flatMap(creatorTypesFor))] : []),
    [project?.spec.itemType, project?.spec.typeRules, codeTypes],
  );

  useEffect(() => {
    if (!project || !tab || !canRun) return;
    const timer = setTimeout(async () => {
      const r = await evaluateSpec(tab.id, project.spec);
      setEvaluation(r && !('error' in r) ? r : null);
    }, 200);
    return () => clearTimeout(timer);
  }, [project?.spec, tab?.id, pageVersion, canRun]);

  // --- Zotero's engine: runs the translator file itself on a copy of the page ---

  const code = useMemo(() => (project ? translatorFile(project) : ''), [project?.spec, project?.tests, project?.output, project?.code?.text]);
  // The tests are not run here; leaving them out avoids a new run when a test is added
  const runnable = useMemo(() => (project ? translatorFile({ ...project, tests: [] }) : ''), [project?.spec, project?.output, project?.code?.text]);

  useEffect(() => {
    engine().ready.then((r) => setEngineState(r.available ? { status: 'idle' } : { status: 'unavailable', error: r.error }));
  }, []);

  const engineRun = useRef(0);
  useEffect(() => {
    if (!tab || !canRun || !runnable || engineState.status === 'unavailable' || engineState.status === 'starting') return;
    const timer = setTimeout(async () => {
      const n = ++engineRun.current;
      setEngineState((s) => ({ status: 'running', result: 'result' in s ? s.result : undefined }));
      const page = await pageHtml(tab.id);
      if (!page || n !== engineRun.current) return;
      const result = await engine()
        .run({ code: runnable, url: page.url, html: page.html })
        .catch((e): EngineResult => ({ targetMatches: false, detected: false, items: [], log: [], error: String(e.message ?? e) }));
      if (n === engineRun.current) setEngineState({ status: 'done', result });
    }, 500);
    return () => clearTimeout(timer);
  }, [runnable, tab?.id, pageVersion, canRun, engineState.status === 'unavailable' || engineState.status === 'starting']);

  // --- picking -------------------------------------------------------------

  const pickApi: PickApi = {
    picking,
    lastPick,
    start: async (key, mode, apply) => {
      if (!tab) return;
      if (picking === key) {
        cancelPick(tab.id);
        setPicking(null);
        return;
      }
      setPicking(key);
      const picked = await pick(tab.id, mode);
      setPicking(null);
      if (!picked) return;
      setLastPick((lp) => ({ ...lp, [key]: picked }));
      apply(picked);
    },
  };

  // --- opening / creating --------------------------------------------------

  const resetView = () => {
    setLastPick({});
    setRefusal(null);
    setUndo(null);
    setQuestion(null);
    setFailedTests([]);
  };

  const openRaw = async (raw: string, source: string) => {
    const result = importTranslator(raw);
    const opened = openCode(result.parsed, result.spec);
    // Code the settings give back unchanged is made from them; all other code is edited as it is
    const same = codeBody(parseTranslatorFile(buildGeneratedFile(result.spec, { embedSpec: false })).code) === codeBody(result.parsed.code);
    const generate = result.complete && (result.origin === 'embedded' || same);
    const projects = await loadProjects();
    const id = result.spec.meta.translatorID;
    if (projects[id] && !confirm(t.confirmReplace(result.spec.meta.label))) return;
    const p: Project = {
      spec: generate ? result.spec : opened.spec,
      tests: result.parsed.testCases,
      code: opened.code,
      importInfo: {
        origin: generate ? result.origin : 'parsed',
        // The code's own warnings, plus those about the file itself
        warnings: generate ? result.warnings : [...new Set([...result.warnings.filter((w) => ['headerMissing', 'notWebTranslator', 'editedAfterGeneration'].includes(w)), ...opened.code.warnings])],
        complete: generate || opened.code.warnings.length === 0,
        source,
      },
      output: { mode: generate ? 'generate' : 'preserve', embedSpec: result.origin === 'embedded' },
      updatedAt: Date.now(),
    };
    resetView();
    commit(p);
    await saveProject(p);
    setDialog(null);
  };

  const createNew = async () => {
    const creator = project?.spec.meta.creator || (await getCreatorName());
    const p = blankProject(tab?.url ?? '', creator);
    resetView();
    commit(p);
    await saveProject(p);
  };

  if (!project) return <div class="loading">{t.loading}</div>;
  const { spec } = project;
  const codeText = directCode?.text ?? parseTranslatorFile(runnable).code.replace(/^\n+/, '');
  const result = engineState.status === 'done' ? engineState.result : null;
  const claudeContext: ClaudeContext = {
    label: spec.meta.label,
    target: spec.meta.target,
    notUnderstood: directCode ? describeWarnings(directCode.warnings) : undefined,
    url: tab?.url,
    result: result ? JSON.stringify({ ...result, log: result.log.slice(-30) }, null, 1).slice(0, 20_000) : undefined,
    tests: failedTests,
  };
  const codeApi: CodeApi | null = directCode
    ? {
        text: directCode.text,
        info: directCode.info,
        show: (start, end) => setTarget((x) => ({ start, end, n: (x?.n ?? 0) + 1 })),
        explain: (b) => setQuestion((x) => ({ action: 'explain', selection: { line: lineOf(directCode.text, b.start), text: directCode.text.slice(b.start, b.end) }, n: (x?.n ?? 0) + 1 })),
      }
    : null;

  return (
    <CodeContext.Provider value={codeApi}>
    <div class="app">
      <header class="topbar">
        <strong title={spec.meta.label}>{spec.meta.label || t.appTitle}</strong>
        <span class="spacer" />
        <button type="button" onClick={createNew}>{t.new}</button>
        <button type="button" onClick={() => setDialog('open')}>{t.open}</button>
        <button type="button" onClick={() => setDialog('projects')}>☰</button>
      </header>

      {picking && (
        <div class="banner picking">
          {t.picking}{' '}
          <button type="button" onClick={() => { cancelPick(tab?.id); setPicking(null); }}>{t.cancel}</button>
        </div>
      )}
      {!canRun && (
        <div class="banner warn">
          <p>{t.cannotRun}</p>
          {/* Firefox MV3 treats host permissions as optional; they must be granted from a user gesture */}
          <button type="button" onClick={async () => { if (await browser.permissions.request({ origins: ['<all_urls>'] })) refreshTab(); }}>
            {t.grantAccess}
          </button>
        </div>
      )}

      {project.importInfo && <ImportBanner info={project.importInfo} onClose={() => updateProject((p) => { delete p.importInfo; })} />}

      <TranslatorSection project={project} tab={tab} updateSpec={updateSpec} onIdChange={async (oldId, p) => { commit(p); await renameProject(oldId, p); }} />

      <Section title={t.secItem} open badge={evaluation?.variant != null ? <span class="count">{t.variantOnPage(evaluation.variant)}</span> : null}>
        <ItemTypeControls spec={spec} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} />
        {directCode && directCode.info.types.length > 1 && !spec.typeRules.length && <p class="hint">{t.typesInCode(directCode.info.types.map(itemTypeLabel).join(', '))}</p>}
        <label class="check">
          <input type="checkbox" checked={spec.useEM} onChange={(e) => updateSpec((s) => { s.useEM = (e.target as HTMLInputElement).checked; })} />
          {t.useEM}
        </label>
        {page?.emFriendly && !spec.useEM && <p class="hint good">{t.emHint}</p>}
        {page && page.meta.length > 0 && <MetaList page={page} spec={spec} allFields={allFields} updateSpec={updateSpec} />}
      </Section>

      <FieldsSection spec={spec} allFields={allFields} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} />
      <CreatorsSection spec={spec} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} creatorTypes={creatorTypes} />

      <TagsSection spec={spec} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} />
      <NotesSection spec={spec} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} />
      <AttachmentsSection spec={spec} updateSpec={updateSpec} evaluation={evaluation} tabId={tab?.id} pickApi={pickApi} />

      <DetectSection spec={spec} tab={tab} evaluation={evaluation} updateSpec={updateSpec} pickApi={pickApi} />
      <PreviewSection spec={spec} evaluation={evaluation} engineState={engineState} />
      <TestsSection key={spec.meta.translatorID} onFailures={setFailedTests} project={project} tabUrl={tab?.url ?? null} evaluation={evaluation} engineState={engineState} code={code} updateProject={updateProject} />
      <CodeSection project={project} code={code} text={codeText} target={target} updateProject={updateProject} setMode={setMode} setText={setCodeText} editGenerated={editGenerated} />
      {undo && undo.after === codeText && (
        <div class="undo">
          <button type="button" onClick={() => { setCodeText(undo.before); setUndo(null); }}>{t.undoSuggestion}</button>
        </div>
      )}
      <ClaudeSection
        key={`claude-${spec.meta.translatorID}`}
        code={codeText}
        context={claudeContext}
        readPage={async () => (tab ? ((await pageHtml(tab.id))?.html ?? null) : null)}
        understood={(text) => {
          const r = readCode({ text, header: project.code?.header ?? null, opened: text }, spec).code;
          return { info: r.info, error: r.error?.message };
        }}
        onApply={(text) => { setUndo({ before: codeText, after: text }); setCodeText(text); }}
        question={question}
        hasProblem={!!result?.error || failedTests.length > 0}
      />

      {/* Appropriate Legal Notices (AGPL-3.0 § 0 and § 5 d) */}
      <footer class="legal">
        Zotero Translator Generator {browser.runtime.getManifest().version} · © 2026 Sondre Bogen-Straume
        <br />
        {t.legalNotice}{' '}
        <a href={REPO_URL} target="_blank" rel="noreferrer">{t.sourceAndLicense}</a>
        <br />
        {t.notAffiliated}
        <label class="language">
          {t.language}
          <select value={language} onChange={(e) => chooseLanguage((e.target as HTMLSelectElement).value as LanguageChoice)}>
            <option value="auto">{t.languageAuto}</option>
            <option value="en" lang="en">English</option>
            <option value="nb" lang="nb">Norsk bokmål</option>
          </select>
        </label>
      </footer>

      {dialog === 'open' && <OpenDialog tabUrl={tab?.url} onOpen={openRaw} onClose={() => setDialog(null)} />}
      {dialog === 'projects' && (
        <ProjectsDialog
          currentId={spec.meta.translatorID}
          onChoose={(p) => { resetView(); commit(p); setDialog(null); }}
          onClose={() => setDialog(null)}
        />
      )}
      {refusal && (
        <div class="toast" role="alert">
          <span>{refusal}</span>
          <button type="button" class="close" title={t.close} onClick={() => setRefusal(null)}>×</button>
        </div>
      )}
    </div>
    </CodeContext.Provider>
  );
}

const withoutIds = (spec: TranslatorSpec) => JSON.stringify(spec, (k, v) => (k === 'id' || k === 'meta' || k === 'testUrls' ? undefined : v));

// ---------------------------------------------------------------------------

function ImportBanner({ info, onClose }: { info: NonNullable<Project['importInfo']>; onClose: () => void }) {
  const lines = describeWarnings(info.warnings);
  return (
    <div class={`banner ${info.complete ? 'ok' : 'warn'}`}>
      <button type="button" class="close" onClick={onClose} title={t.close}>×</button>
      <p>
        <strong>{info.source}</strong> · {info.origin === 'embedded' ? t.importedEmbedded : t.importedParsed}
      </p>
      {!info.complete && <p>{t.importIncomplete}</p>}
      {lines.length > 0 && (
        <details>
          <summary>{t.importNotShown}</summary>
          <ul>{lines.map((l) => <li>{l}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function TranslatorSection(props: {
  project: Project;
  tab: TabState | null;
  updateSpec: (fn: (s: TranslatorSpec) => void) => void;
  onIdChange: (oldId: string, p: Project) => void;
}) {
  const { spec } = props.project;
  let targetOk: boolean | null = null;
  try {
    if (props.tab && spec.meta.target) targetOk = new RegExp(spec.meta.target).test(props.tab.url);
  } catch {
    targetOk = false;
  }
  return (
    <Section title={t.secTranslator} open>
      <Field label={t.label}>
        <input value={spec.meta.label} onInput={(e) => props.updateSpec((s) => { s.meta.label = (e.target as HTMLInputElement).value; })} />
      </Field>
      <Field label={t.creator}>
        <input
          value={spec.meta.creator}
          onInput={(e) => {
            const v = (e.target as HTMLInputElement).value;
            props.updateSpec((s) => { s.meta.creator = v; });
            setCreatorName(v);
          }}
        />
      </Field>
      <Field
        label={t.target}
        hint={targetOk === null ? undefined : <span class={targetOk ? 'good' : 'bad'}>{targetOk ? `✓ ${t.targetMatches}` : `✗ ${t.targetNoMatch}`}</span>}
      >
        <input class="mono" spellcheck={false} value={spec.meta.target} onInput={(e) => props.updateSpec((s) => { s.meta.target = (e.target as HTMLInputElement).value; })} />
      </Field>
      <div class="row">
        <Field label={t.priority}>
          <input type="number" value={spec.meta.priority} onInput={(e) => props.updateSpec((s) => { s.meta.priority = Number((e.target as HTMLInputElement).value) || 100; })} />
        </Field>
        <Field label={t.translatorId}>
          <div class="selector-input">
            <input class="mono" readOnly value={spec.meta.translatorID} />
            <button
              type="button"
              onClick={() => {
                const oldId = spec.meta.translatorID;
                const p = structuredClone(props.project);
                p.spec.meta.translatorID = uuid();
                props.onIdChange(oldId, p);
              }}
            >
              {t.newId}
            </button>
          </div>
        </Field>
      </div>
    </Section>
  );
}

function MetaList(props: { page: PageInfo; spec: TranslatorSpec; allFields: string[]; updateSpec: (fn: (s: TranslatorSpec) => void) => void }) {
  return (
    <details class="meta-list">
      <summary>{t.pageMeta(props.page.meta.length)}</summary>
      {props.page.jsonLd && <p class="hint">{t.jsonLd}</p>}
      <table>
        {props.page.meta.map((m) => (
          <tr>
            <td class="mono">{m.key}</td>
            <td class="value">{m.value}</td>
            <td>
              <select
                value=""
                onChange={(e) => {
                  const field = (e.target as HTMLSelectElement).value;
                  if (!field) return;
                  props.updateSpec((s) => {
                    s.fields.push({ id: uid(), field, source: { kind: 'selector', selector: m.selector, attribute: 'content' }, fallbacks: [], transforms: [], rules: [] });
                  });
                }}
              >
                <option value="">{t.useForField}</option>
                {props.allFields.map((f) => <option value={f}>{f}</option>)}
              </select>
            </td>
          </tr>
        ))}
      </table>
    </details>
  );
}

function DetectSection(props: {
  spec: TranslatorSpec;
  tab: TabState | null;
  evaluation: Evaluation | null;
  updateSpec: (fn: (s: TranslatorSpec) => void) => void;
  pickApi: PickApi;
}) {
  const { spec, evaluation, updateSpec, pickApi } = props;
  const detected = evaluation?.detected;
  const status =
    detected === 'multiple'
      ? t.multipleResults(evaluation!.searchResults.length)
      : detected
        ? t.detectedAs(itemTypeLabel(detected))
        : t.notDetected;
  let urlOk: boolean | null = null;
  try {
    if (props.tab && spec.detection.urlPattern) urlOk = new RegExp(spec.detection.urlPattern).test(props.tab.url);
  } catch {
    urlOk = false;
  }
  return (
    <Section title={t.secDetect} badge={evaluation && <span class={`count ${detected ? '' : 'zero'}`}>{status}</span>}>
      <Field label={t.urlPattern} hint={urlOk === null ? undefined : <span class={urlOk ? 'good' : 'bad'}>{urlOk ? '✓' : '✗'}</span>}>
        <div class="selector-input">
          <input class="mono" spellcheck={false} value={spec.detection.urlPattern} onInput={(e) => updateSpec((s) => { s.detection.urlPattern = (e.target as HTMLInputElement).value; })} />
          <button type="button" disabled={!props.tab} onClick={() => props.tab && updateSpec((s) => { s.detection.urlPattern = suggestUrlPattern(props.tab!.url); })}>
            {t.urlPatternFromPage}
          </button>
        </div>
      </Field>
      <Field label={t.detectSelector}>
        <SelectorInput
          value={spec.detection.selector}
          tabId={props.tab?.id}
          picking={pickApi.picking === 'detect'}
          onInput={(v) => updateSpec((s) => { s.detection.selector = v; })}
          onPick={() => pickApi.start('detect', 'single', (p) => updateSpec((s) => { s.detection.selector = p.candidates[0].selector; }))}
        />
      </Field>
      <label class="check">
        <input type="checkbox" checked={spec.multiple.enabled} onChange={(e) => updateSpec((s) => { s.multiple.enabled = (e.target as HTMLInputElement).checked; })} />
        {t.multiple}
      </label>
      {spec.multiple.enabled && (
        <>
          <Field label={t.rowSelector}>
            <SelectorInput
              value={spec.multiple.rowSelector}
              tabId={props.tab?.id}
              count={evaluation?.searchResults.length}
              picking={pickApi.picking === 'rows'}
              onInput={(v) => updateSpec((s) => { s.multiple.rowSelector = v; })}
              onPick={() =>
                pickApi.start('rows', 'similar', (p) =>
                  updateSpec((s) => {
                    // Result rows must be links; walk the picked selector down to an <a> if needed
                    const sel = p.candidates[0].selector;
                    s.multiple.rowSelector = p.tag === 'a' ? sel : `${sel} a`;
                  }),
                )
              }
            />
          </Field>
          <Alternatives candidates={pickApi.lastPick.rows?.candidates} current={spec.multiple.rowSelector} tabId={props.tab?.id} onChoose={(sel) => updateSpec((s) => { s.multiple.rowSelector = sel; })} />
          {!spec.detection.urlPattern && !spec.detection.selector && <p class="hint">{t.multipleNoCondition}</p>}
          {evaluation && evaluation.searchResults.length > 0 && (
            <ul class="results">
              {evaluation.searchResults.slice(0, 8).map((r) => <li title={r.url}>{r.title}</li>)}
              {evaluation.searchResults.length > 8 && <li>…</li>}
            </ul>
          )}
        </>
      )}
      <CustomCode kinds={['detection', 'searchResults']} />
    </Section>
  );
}

/** The translator file as it is downloaded: generated from the settings, or the edited code. */
function translatorFile(project: Project): string {
  if (project.output.mode === 'preserve' && project.code) {
    return buildPreservedFile(asParsed(project.code), project.spec, project.tests);
  }
  return buildGeneratedFile(project.spec, { tests: project.tests, embedSpec: project.output.embedSpec });
}

function CodeSection(props: {
  project: Project;
  /** The whole file, as downloaded */
  code: string;
  /** The code without header and tests */
  text: string;
  target: EditorTarget | null;
  updateProject: (fn: (p: Project) => void) => void;
  setMode: (mode: Project['output']['mode']) => void;
  setText: (text: string) => void;
  editGenerated: () => void;
}) {
  const { project, code } = props;
  const [show, setShow] = useState(false);
  const [large, setLarge] = useState(false);
  const [copied, setCopied] = useState(false);
  const direct = project.output.mode === 'preserve' ? project.code : undefined;
  const preserve = !!direct;
  // “Show in the code” opens the editor
  useEffect(() => { if (props.target) setShow(true); }, [props.target?.n]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: fileName(project.spec) });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const invalid = invalidPatterns(project.spec);

  return (
    <Section title={t.secCode} open>
      {invalid.length > 0 && (
        <div class="banner warn inline">
          <p>{t.invalidRegex}</p>
          <ul>{invalid.map((p) => <li class="mono">{p}</li>)}</ul>
        </div>
      )}
      {project.code && (
        <div class="radios">
          <label class="check">
            <input type="radio" checked={!preserve} onChange={() => props.setMode('generate')} />
            {t.modeGenerate}
          </label>
          <label class="check">
            <input type="radio" checked={preserve} onChange={() => props.setMode('preserve')} />
            {t.modePreserve}
          </label>
        </div>
      )}
      {!preserve && (
        <label class="check">
          <input type="checkbox" checked={project.output.embedSpec} onChange={(e) => props.updateProject((p) => { p.output.embedSpec = (e.target as HTMLInputElement).checked; })} />
          <span>
            {t.embedSpec}
            <br />
            <span class="hint">{t.embedSpecHint}</span>
          </span>
        </label>
      )}
      <div class="buttons">
        <button type="button" class="primary" onClick={download}>{t.download}</button>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? t.copied : t.copy}
        </button>
        <button type="button" onClick={() => setShow(!show)}>{show ? t.hideCode : t.showCode}</button>
      </div>
      {show && !direct && (
        <>
          <p class="hint">{t.editCodeHint}</p>
          <div class="buttons"><button type="button" onClick={props.editGenerated}>{t.editCode}</button></div>
          <pre class="code">{code}</pre>
        </>
      )}
      {direct?.error && <p class="banner warn inline" role="alert">{t.codeSyntaxError(direct.error.message)}</p>}
      {show && direct && (
        <div class={`editor-frame ${large ? 'large' : ''}`}>
          <div class="buttons">
            <button type="button" class="small" onClick={() => setLarge(!large)}>{large ? t.shrink : t.enlarge}</button>
            {direct.text !== direct.opened && (
              <button type="button" class="small" onClick={() => confirm(t.confirmRestore) && props.setText(direct.opened)}>{t.restoreCode}</button>
            )}
          </div>
          <CodeEditor key={`${project.spec.meta.translatorID}-${t.languageCode}`} value={direct.text} onChange={props.setText} blocks={direct.info.blocks} error={direct.error} target={props.target} />
          {direct.info.blocks.length > 0 && <p class="hint">{t.customLegend}</p>}
        </div>
      )}
      <CustomCode kinds={['function', 'custom', 'topLevel']} />
      <p class="hint">{t.install}</p>
    </Section>
  );
}

function ProjectsDialog(props: { currentId: string; onChoose: (p: Project) => void; onClose: () => void }) {
  const [projects, setProjects] = useState<Record<string, Project> | null>(null);
  useEffect(() => {
    loadProjects().then(setProjects);
  }, []);
  const list = Object.values(projects ?? {}).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <div class="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="dialog">
        <header>
          <strong>{t.projects}</strong>
          <button type="button" class="close" onClick={props.onClose}>×</button>
        </header>
        {projects && list.length === 0 && <p class="hint">{t.noProjects}</p>}
        <ul class="pick-list">
          {list.map((p) => (
            <li class={p.spec.meta.translatorID === props.currentId ? 'current' : ''}>
              <button type="button" class="link" onClick={() => props.onChoose(p)}>
                <strong>{p.spec.meta.label}</strong>
                <span class="hint">{new Date(p.updatedAt).toLocaleString(document.documentElement.lang)}</span>
              </button>
              <button
                type="button"
                class="icon"
                title={t.delete}
                onClick={async () => {
                  if (!confirm(t.confirmDelete)) return;
                  await deleteProject(p.spec.meta.translatorID);
                  setProjects(await loadProjects());
                }}
              >
                🗑
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
