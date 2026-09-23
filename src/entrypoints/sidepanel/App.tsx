// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Evaluation } from '@/lib/evaluate';
import { fileName, invalidPatterns, type TestCase } from '@/lib/generator';
import { describeWarnings, t } from '@/lib/i18n';
import { importTranslator } from '@/lib/importer';
import type { PageInfo, PickMode, PickedElement } from '@/lib/messages';
import { escapeRegex, newSpec, uid, uuid, type TranslatorSpec } from '@/lib/model';
import { creatorTypesFor, fieldsFor, itemTypeLabel, itemTypes } from '@/lib/schema';
import { buildGeneratedFile, buildPreservedFile, parseTranslatorFile } from '@/lib/translatorFile';
import { Section, Field, SelectorInput, Alternatives, Count } from './components';
import { CreatorsSection, FieldsSection } from './mapping';
import { OpenDialog } from './OpenDialog';
import { activeTab, cancelPick, ensureContent, evaluateSpec, pageInfo, pick } from './tab';
import {
  currentProjectId,
  deleteProject,
  getCreatorName,
  loadProjects,
  renameProject,
  saveProject,
  setCreatorName,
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

export function App() {
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<TabState | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const [canRun, setCanRun] = useState(true);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [lastPick, setLastPick] = useState<Record<string, PickedElement>>({});
  const [dialog, setDialog] = useState<'open' | 'projects' | null>(null);
  const [pageVersion, setPageVersion] = useState(0);
  const saveTimer = useRef<number>();
  // Updates can arrive after an await (element picking), so read the latest project from a ref
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;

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
    commit({ ...current, spec });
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

  const itemFields = useMemo(() => (project ? fieldsFor(project.spec.itemType) : []), [project?.spec.itemType]);

  useEffect(() => {
    if (!project || !tab || !canRun) return;
    const timer = setTimeout(async () => {
      const r = await evaluateSpec(tab.id, project.spec, itemFields);
      setEvaluation(r && !('error' in r) ? r : null);
    }, 200);
    return () => clearTimeout(timer);
  }, [project?.spec, tab?.id, pageVersion, canRun]);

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

  const openRaw = async (raw: string, source: string) => {
    const result = importTranslator(raw);
    const projects = await loadProjects();
    const id = result.spec.meta.translatorID;
    if (projects[id] && !confirm(t.confirmReplace(result.spec.meta.label))) return;
    const p: Project = {
      spec: result.spec,
      tests: result.parsed.testCases,
      original: raw,
      importInfo: { origin: result.origin, warnings: result.warnings, complete: result.complete, source },
      output: { mode: result.complete ? 'generate' : 'preserve', embedSpec: result.origin === 'embedded' },
      updatedAt: Date.now(),
    };
    setLastPick({});
    commit(p);
    await saveProject(p);
    setDialog(null);
  };

  const createNew = async () => {
    const creator = project?.spec.meta.creator || (await getCreatorName());
    const p = blankProject(tab?.url ?? '', creator);
    setLastPick({});
    commit(p);
    await saveProject(p);
  };

  if (!project) return <div class="loading">{t.loading}</div>;
  const { spec } = project;

  return (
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

      <Section title={t.secItem} open>
        <Field label={t.itemType}>
          <select value={spec.itemType} onChange={(e) => updateSpec((s) => { s.itemType = (e.target as HTMLSelectElement).value; })}>
            {itemTypes().map((it) => <option value={it.id}>{it.label}</option>)}
          </select>
        </Field>
        <label class="check">
          <input type="checkbox" checked={spec.useEM} onChange={(e) => updateSpec((s) => { s.useEM = (e.target as HTMLInputElement).checked; })} />
          {t.useEM}
        </label>
        {page?.emFriendly && !spec.useEM && <p class="hint good">{t.emHint}</p>}
        {page && page.meta.length > 0 && <MetaList page={page} spec={spec} itemFields={itemFields} updateSpec={updateSpec} />}
      </Section>

      <FieldsSection spec={spec} itemFields={itemFields} updateSpec={updateSpec} evaluation={evaluation} page={page} tabId={tab?.id} pickApi={pickApi} />
      <CreatorsSection spec={spec} updateSpec={updateSpec} evaluation={evaluation} tabId={tab?.id} pickApi={pickApi} creatorTypes={creatorTypesFor(spec.itemType)} />

      <Section title={t.secTags} badge={spec.tagSelector ? <Count n={evaluation?.tagMatches} /> : null}>
        <Field label={t.tagSelector}>
          <SelectorInput
            value={spec.tagSelector}
            tabId={tab?.id}
            count={evaluation?.tagMatches}
            picking={picking === 'tags'}
            onInput={(v) => updateSpec((s) => { s.tagSelector = v; })}
            onPick={() => pickApi.start('tags', 'similar', (p) => updateSpec((s) => { s.tagSelector = p.candidates[0].selector; }))}
          />
        </Field>
        <Alternatives candidates={lastPick.tags?.candidates} current={spec.tagSelector} tabId={tab?.id} onChoose={(sel) => updateSpec((s) => { s.tagSelector = sel; })} />
      </Section>

      <Section title={t.secAttachments}>
        <label class="check">
          <input type="checkbox" checked={spec.attachments.snapshot} onChange={(e) => updateSpec((s) => { s.attachments.snapshot = (e.target as HTMLInputElement).checked; })} />
          {t.snapshot}
        </label>
        <Field label={t.pdfLink} hint={evaluation?.pdfUrl ? <span class="mono">{evaluation.pdfUrl}</span> : undefined}>
          <SelectorInput
            value={spec.attachments.pdfSelector}
            tabId={tab?.id}
            count={spec.attachments.pdfSelector ? (evaluation?.pdfUrl ? 1 : 0) : null}
            picking={picking === 'pdf'}
            onInput={(v) => updateSpec((s) => { s.attachments.pdfSelector = v; })}
            onPick={() => pickApi.start('pdf', 'single', (p) => updateSpec((s) => { s.attachments.pdfSelector = p.candidates[0].selector; }))}
          />
        </Field>
      </Section>

      <DetectSection spec={spec} tab={tab} evaluation={evaluation} updateSpec={updateSpec} pickApi={pickApi} />
      <PreviewSection spec={spec} evaluation={evaluation} />
      <TestsSection project={project} tab={tab} evaluation={evaluation} updateProject={updateProject} />
      <CodeSection project={project} itemFields={itemFields} updateProject={updateProject} />

      {/* Appropriate Legal Notices (AGPL-3.0 § 0 and § 5 d) */}
      <footer class="legal">
        Zotero Translator Generator {browser.runtime.getManifest().version} · © 2026 Sondre Bogen-Straume
        <br />
        {t.legalNotice}{' '}
        <a href={REPO_URL} target="_blank" rel="noreferrer">{t.sourceAndLicense}</a>
      </footer>

      {dialog === 'open' && <OpenDialog tabUrl={tab?.url} onOpen={openRaw} onClose={() => setDialog(null)} />}
      {dialog === 'projects' && (
        <ProjectsDialog
          currentId={spec.meta.translatorID}
          onChoose={(p) => { setLastPick({}); commit(p); setDialog(null); }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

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
      {lines.length > 0 && <ul>{lines.map((l) => <li>{l}</li>)}</ul>}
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

function MetaList(props: { page: PageInfo; spec: TranslatorSpec; itemFields: string[]; updateSpec: (fn: (s: TranslatorSpec) => void) => void }) {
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
                    s.fields.push({ id: uid(), field, source: { kind: 'selector', selector: m.selector, attribute: 'content' }, transforms: [] });
                  });
                }}
              >
                <option value="">{t.useForField}</option>
                {props.itemFields.map((f) => <option value={f}>{f}</option>)}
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
    </Section>
  );
}

function PreviewSection({ spec, evaluation }: { spec: TranslatorSpec; evaluation: Evaluation | null }) {
  const item = evaluation?.item;
  return (
    <Section title={t.secPreview} open>
      {spec.useEM && <p class="hint">{t.emNote}</p>}
      {item && (
        <table class="preview">
          <tr><th>itemType</th><td>{itemTypeLabel(item.itemType)}</td></tr>
          {Object.entries(item)
            .filter(([k]) => !['itemType', 'creators', 'tags', 'notes', 'seeAlso', 'attachments'].includes(k))
            .map(([k, v]) => <tr><th>{k}</th><td>{String(v)}</td></tr>)}
          {item.creators.map((c) => (
            <tr><th>{c.creatorType}</th><td>{c.fieldMode ? c.lastName : `${c.lastName}, ${c.firstName}`}</td></tr>
          ))}
          {item.tags.length > 0 && <tr><th>tags</th><td>{item.tags.map((x) => x.tag).join('; ')}</td></tr>}
          {item.attachments.length > 0 && <tr><th>attachments</th><td>{item.attachments.map((a) => a.title).join('; ')}</td></tr>}
        </table>
      )}
      <p class="hint">{t.previewNote}</p>
    </Section>
  );
}

function TestsSection(props: { project: Project; tab: TabState | null; evaluation: Evaluation | null; updateProject: (fn: (p: Project) => void) => void }) {
  const { project, tab, evaluation } = props;
  const existing = tab ? project.tests.findIndex((x) => x.url === tab.url) : -1;
  const capture = () => {
    if (!tab || !evaluation?.detected) return;
    const test: TestCase =
      evaluation.detected === 'multiple'
        ? { type: 'web', url: tab.url, items: 'multiple' }
        : { type: 'web', url: tab.url, items: [structuredClone(evaluation.item)] };
    props.updateProject((p) => {
      const i = p.tests.findIndex((x) => x.url === tab.url);
      if (i === -1) p.tests.push(test);
      else p.tests[i] = test;
    });
  };
  return (
    <Section title={t.secTests} badge={<span class="count">{project.tests.length}</span>}>
      {project.tests.length === 0 && <p class="hint">{t.noTests}</p>}
      <ul class="tests">
        {project.tests.map((test, i) => (
          <li>
            <span class="mono url" title={test.url}>{test.url}</span>
            <span class="hint">{test.items === 'multiple' ? t.testMultiple : t.testItems(test.items.length)}</span>
            <button type="button" class="icon" title={t.remove} onClick={() => props.updateProject((p) => { p.tests.splice(i, 1); })}>×</button>
          </li>
        ))}
      </ul>
      <button type="button" disabled={!evaluation?.detected} onClick={capture}>
        {existing === -1 ? t.addTest : t.updateTest}
      </button>
      {project.spec.useEM && <p class="hint">{t.testNoteEM}</p>}
    </Section>
  );
}

function CodeSection(props: { project: Project; itemFields: string[]; updateProject: (fn: (p: Project) => void) => void }) {
  const { project } = props;
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const preserve = project.output.mode === 'preserve' && !!project.original;

  const code = useMemo(() => {
    if (preserve) return buildPreservedFile(parseTranslatorFile(project.original!), project.spec, project.tests);
    return buildGeneratedFile(project.spec, { itemFields: props.itemFields, tests: project.tests, embedSpec: project.output.embedSpec });
  }, [project.spec, project.tests, project.output, project.original]);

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
      {project.original && (
        <div class="radios">
          <label class="check">
            <input type="radio" checked={!preserve} onChange={() => props.updateProject((p) => { p.output.mode = 'generate'; })} />
            {t.modeGenerate}
          </label>
          <label class="check">
            <input type="radio" checked={preserve} onChange={() => props.updateProject((p) => { p.output.mode = 'preserve'; })} />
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
      {show && <pre class="code">{code}</pre>}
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
                <span class="hint">{new Date(p.updatedAt).toLocaleString()}</span>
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
