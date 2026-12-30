// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Field and creator mapping sections of the side panel, and the shared source editor.

import { useContext } from 'preact/hooks';
import type { Evaluation } from '@/lib/evaluate';
import { variantsOf } from '@/lib/generator';
import { t } from '@/lib/i18n';
import type { PageInfo, PickedElement } from '@/lib/messages';
import {
  DEFAULT_VARIANT,
  emptySelector,
  newCreator,
  partName,
  templateNames,
  uid,
  type CreatorMapping,
  type FieldMapping,
  type ListFrom,
  type NameFormat,
  type Transform,
  type TranslatorSpec,
  type ValueChain,
  type ValueSource,
} from '@/lib/model';
import { creatorTypeLabel, fieldLabel, itemTypeLabel, resolveField } from '@/lib/schema';
import { Alternatives, Field, Section, SelectorInput } from './components';
import { CodeContext, CodeRef, CustomCode } from './custom';
import type { PickApi } from './App';

export type UpdateSpec = (fn: (s: TranslatorSpec) => void) => void;

const ATTRIBUTES = ['', 'href', 'src', 'content', 'datetime', 'title', 'alt', 'value'];

const TRANSFORMS: { kind: Transform['kind']; label: () => string; make: () => Transform }[] = [
  { kind: 'regex', label: () => t.tRegex, make: () => ({ kind: 'regex', pattern: '' }) },
  { kind: 'replace', label: () => t.tReplace, make: () => ({ kind: 'replace', pattern: '', replacement: '' }) },
  { kind: 'date', label: () => t.tDate, make: () => ({ kind: 'date' }) },
  { kind: 'doi', label: () => t.tDoi, make: () => ({ kind: 'doi' }) },
  { kind: 'isbn', label: () => t.tIsbn, make: () => ({ kind: 'isbn' }) },
  { kind: 'issn', label: () => t.tIssn, make: () => ({ kind: 'issn' }) },
  { kind: 'titleCase', label: () => t.tTitleCase, make: () => ({ kind: 'titleCase' }) },
  { kind: 'prefix', label: () => t.tPrefix, make: () => ({ kind: 'prefix', value: '' }) },
  { kind: 'suffix', label: () => t.tSuffix, make: () => ({ kind: 'suffix', value: '' }) },
  { kind: 'map', label: () => t.tMap, make: () => ({ kind: 'map', name: 'Table', entries: [], unmatched: 'keep' }) },
  { kind: 'formatDate', label: () => t.tFormatDate, make: () => ({ kind: 'formatDate', locale: 'nb' }) },
];

/** `a = b` lines ↔ table entries; the first `=` (or a tab) separates value and replacement. */
function entriesToText(entries: [string, string][]): string {
  return entries.map(([k, v]) => `${k} = ${v}`).join('\n');
}

function textToEntries(text: string): [string, string][] {
  const out: [string, string][] = [];
  for (const line of text.split('\n')) {
    const m = /^(.*?)\s*(?:=|\t)\s*(.*)$/.exec(line);
    if (m && m[1].trim()) out.push([m[1].trim(), m[2].trim()]);
  }
  return out;
}

/** Sensible transforms for a field, added automatically when it is created. */
function defaultTransforms(field: string): Transform[] {
  if (/^(date|dateDecided|dateEnacted|issueDate|filingDate|accessDate)$/.test(field)) return [{ kind: 'date' }];
  if (field === 'DOI') return [{ kind: 'doi' }];
  if (field === 'ISBN') return [{ kind: 'isbn' }];
  if (field === 'ISSN') return [{ kind: 'issn' }];
  return [];
}

export function defaultAttribute(field: string, p: PickedElement): string {
  const has = (a: string) => p.attributes.some((x) => x.name === a);
  if (p.tag === 'meta') return 'content';
  if (has('datetime')) return 'datetime';
  if (p.tag === 'img') return 'src';
  if (field === 'url' && has('href')) return 'href';
  return '';
}

// --- "Applies to" (type rules) --------------------------------------------------

/** Chips to limit a mapping to some type rules; nothing selected = all. Hidden without rules. */
export function RulesChips(props: { spec: TranslatorSpec; value: string[]; onChange: (v: string[]) => void }) {
  if (!props.spec.typeRules.length) return null;
  const options = [
    ...props.spec.typeRules.map((r) => ({ id: r.id, name: r.name || itemTypeLabel(r.itemType) })),
    ...(props.spec.ruleFallback === 'default' ? [{ id: DEFAULT_VARIANT, name: t.defaultRule }] : []),
  ];
  const toggle = (id: string) =>
    props.onChange(props.value.includes(id) ? props.value.filter((x) => x !== id) : [...props.value, id]);
  return (
    <div class="rules-chips">
      <span class="hint">{t.appliesTo}:</span>
      <button type="button" class={`chip ${props.value.length ? '' : 'on'}`} onClick={() => props.onChange([])}>
        {t.allTypes}
      </button>
      {options.map((o) => (
        <button type="button" class={`chip ${props.value.includes(o.id) ? 'on' : ''}`} onClick={() => toggle(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

// --- Source editor ----------------------------------------------------------------

type SourceUi = 'selector' | 'meta' | 'label' | 'constant' | 'url' | 'template' | 'jsonld';

function sourceUi(s: ValueSource): SourceUi {
  if (s.kind === 'selector') return s.selector.startsWith('meta[') ? 'meta' : 'selector';
  return s.kind;
}

/** Editor for one value source: element, meta tag, fact box label, fixed value or page URL. */
export function SourceEditor(props: {
  source: ValueSource;
  onChange: (s: ValueSource) => void;
  pickKey: string;
  field?: string;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
  matches?: number | null;
  /** Offer "all matches, joined" (fields only). */
  allowAll?: boolean;
  /** Offer templates (not inside a template part). */
  allowTemplate?: boolean;
  onRemove?: () => void;
}) {
  const { source, pickApi } = props;
  const ui = sourceUi(source);
  const picked = pickApi.lastPick[props.pickKey];
  const attrOptions = [...new Set([...ATTRIBUTES, ...(picked?.attributes.map((a) => a.name) ?? []), source.kind === 'selector' ? source.attribute : ''])];
  const set = (s: ValueSource) => props.onChange(s);

  return (
    <div class="source">
      <div class="row">
        <select
          value={ui}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value as SourceUi;
            if (v === 'constant') set({ kind: 'constant', value: '' });
            else if (v === 'url') set({ kind: 'url' });
            else if (v === 'label') set({ kind: 'label', label: '' });
            else if (v === 'template') set({ kind: 'template', template: '', parts: [] });
            else if (v === 'jsonld') set({ kind: 'jsonld', path: props.page?.jsonLdPaths?.[0]?.path ?? '' });
            // A meta source is a `meta[...]` selector; start with the first tag on the page
            else if (v === 'meta') set({ kind: 'selector', selector: props.page?.meta[0]?.selector ?? 'meta[name=""]', attribute: 'content' });
            else set({ kind: 'selector', selector: '', attribute: '' });
          }}
        >
          <option value="selector">{t.sourceSelector}</option>
          <option value="meta">{t.sourceMeta}</option>
          <option value="label">{t.sourceLabel}</option>
          <option value="jsonld">{t.sourceJsonLd}</option>
          <option value="constant">{t.sourceConstant}</option>
          <option value="url">{t.sourceUrl}</option>
          {(props.allowTemplate || source.kind === 'template') && <option value="template">{t.sourceTemplate}</option>}
        </select>
        {props.onRemove && (
          <button type="button" class="icon" title={t.remove} onClick={props.onRemove}>×</button>
        )}
      </div>

      {source.kind === 'selector' && ui === 'meta' && (
        <select value={source.selector} onChange={(e) => set({ ...source, selector: (e.target as HTMLSelectElement).value, attribute: 'content' })}>
          <option value="">{t.chooseMeta}</option>
          {source.selector && !props.page?.meta.some((x) => x.selector === source.selector) && <option value={source.selector}>{source.selector}</option>}
          {props.page?.meta.map((x) => <option value={x.selector}>{x.key}: {x.value.slice(0, 50)}</option>)}
        </select>
      )}

      {source.kind === 'selector' && ui === 'selector' && (
        <>
          <div class="row">
            <SelectorInput
              value={source.selector}
              tabId={props.tabId}
              count={props.matches}
              picking={pickApi.picking === props.pickKey}
              onInput={(v) => set({ ...source, selector: v })}
              onPick={() =>
                pickApi.start(props.pickKey, source.all ? 'similar' : 'single', (p) =>
                  set({ ...source, selector: p.candidates[0].selector, attribute: defaultAttribute(props.field ?? '', p) }),
                )
              }
            />
            <select
              class="attr"
              title={t.attribute}
              value={source.attribute}
              onChange={(e) => {
                let v = (e.target as HTMLSelectElement).value;
                if (v === '*') v = prompt(t.attrOther) ?? '';
                set({ ...source, attribute: v });
              }}
            >
              {attrOptions.map((a) => <option value={a}>{a || t.attrText}</option>)}
              <option value="*">{t.attrOther}</option>
            </select>
          </div>
          <Alternatives candidates={picked?.candidates} current={source.selector} tabId={props.tabId} onChoose={(sel) => set({ ...source, selector: sel })} />
        </>
      )}

      {source.kind === 'selector' && ui === 'selector' && !source.attribute && !source.all && (
        <input
          class="mono small"
          placeholder={t.excludePlaceholder}
          title={t.exclude}
          value={source.exclude ?? ''}
          onInput={(e) => {
            const v = (e.target as HTMLInputElement).value;
            const next = { ...source };
            if (v) next.exclude = v;
            else delete next.exclude;
            set(next);
          }}
        />
      )}

      {source.kind === 'selector' && props.allowAll && (
        <label class="check small">
          <input type="checkbox" checked={!!source.all} onChange={(e) => set({ ...source, all: (e.target as HTMLInputElement).checked, join: source.join ?? ', ' })} />
          {t.allMatches}
          {source.all && (
            <input
              class="mono join"
              value={(source.join ?? ', ').replace(/\n/g, '\\n')}
              onInput={(e) => set({ ...source, join: (e.target as HTMLInputElement).value.replace(/\\n/g, '\n') })}
            />
          )}
        </label>
      )}

      {source.kind === 'label' && (
        <input value={source.label} placeholder={t.labelText} onInput={(e) => set({ kind: 'label', label: (e.target as HTMLInputElement).value })} />
      )}

      {source.kind === 'constant' && (
        <input value={source.value} placeholder={t.value} onInput={(e) => set({ kind: 'constant', value: (e.target as HTMLInputElement).value })} />
      )}

      {source.kind === 'jsonld' && (
        <>
          <input
            class="mono"
            list={`${props.pickKey}-jsonld`}
            value={source.path}
            placeholder={t.jsonLdPath}
            onInput={(e) => set({ kind: 'jsonld', path: (e.target as HTMLInputElement).value.trim() })}
          />
          <datalist id={`${props.pickKey}-jsonld`}>
            {props.page?.jsonLdPaths?.map((x) => <option value={x.path}>{x.value}</option>)}
          </datalist>
          {props.page && !props.page.jsonLdPaths?.length && <span class="hint">{t.noJsonLd}</span>}
        </>
      )}

      {source.kind === 'template' && <TemplateEditor {...props} source={source} />}
    </div>
  );
}

/** Template text and one editor per `{part}`; parts are added as they appear in the text. */
function TemplateEditor(props: Parameters<typeof SourceEditor>[0] & { source: Extract<ValueSource, { kind: 'template' }> }) {
  const { source } = props;
  const names = templateNames(source.template);
  const setTemplate = (template: string) => {
    const parts = [...source.parts];
    for (const name of templateNames(template)) {
      if (!parts.some((p) => p.name === name)) parts.push({ name: partName(name), source: emptySelector(), fallbacks: [], transforms: [] });
    }
    props.onChange({ ...source, template, parts });
  };
  return (
    <div class="template">
      <input class="mono" value={source.template} placeholder={t.templatePlaceholder} onInput={(e) => setTemplate((e.target as HTMLInputElement).value)} />
      <span class="hint">{t.templateHint}</span>
      {source.parts.map((part, i) => (
        <div class="template-part">
          <div class="mapping-head">
            <span class="mono">{`{${part.name}}`}</span>
            {!names.includes(part.name) && <span class="hint">{t.partUnused}</span>}
            <span class="spacer" />
            <button type="button" class="icon" title={t.remove} onClick={() => props.onChange({ ...source, parts: source.parts.filter((_, j) => j !== i) })}>×</button>
          </div>
          <ChainEditor
            chain={part}
            onChange={(c) => props.onChange({ ...source, parts: source.parts.map((x, j) => (j === i ? { ...x, ...c } : x)) })}
            pickKey={`${props.pickKey}:${part.name}`}
            page={props.page}
            tabId={props.tabId}
            pickApi={props.pickApi}
          />
        </div>
      ))}
    </div>
  );
}

/** A source, its fallbacks ("if empty, use …") and clean-up. */
export function ChainEditor(props: {
  chain: ValueChain;
  onChange: (c: ValueChain) => void;
  pickKey: string;
  field?: string;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
  matches?: number | null;
  allowAll?: boolean;
  allowTemplate?: boolean;
}) {
  const { chain } = props;
  const set = (patch: Partial<ValueChain>) => props.onChange({ ...chain, ...patch });
  const common = { field: props.field, page: props.page, tabId: props.tabId, pickApi: props.pickApi, allowTemplate: props.allowTemplate };
  return (
    <>
      <SourceEditor {...common} source={chain.source} onChange={(source) => set({ source })} pickKey={props.pickKey} matches={props.matches} allowAll={props.allowAll} />
      {chain.fallbacks.map((fb, i) => (
        <div class="fallback">
          <span class="hint">{t.fallback}:</span>
          <SourceEditor
            {...common}
            source={fb}
            onChange={(src) => set({ fallbacks: chain.fallbacks.map((x, j) => (j === i ? src : x)) })}
            onRemove={() => set({ fallbacks: chain.fallbacks.filter((_, j) => j !== i) })}
            pickKey={`${props.pickKey}:fb${i}`}
          />
        </div>
      ))}
      <button type="button" class="link-button" onClick={() => set({ fallbacks: [...chain.fallbacks, emptySelector()] })}>
        {t.addFallback}
      </button>
      <Transforms transforms={chain.transforms} onChange={(transforms) => set({ transforms })} />
    </>
  );
}

// --- Fields -------------------------------------------------------------------------

/** Every field valid for at least one of the spec's item types, in schema order. */
export function allFieldsFor(spec: TranslatorSpec, fieldsFor: (type: string) => string[]): string[] {
  const out: string[] = [];
  for (const v of variantsOf(spec)) for (const f of fieldsFor(v.itemType)) if (!out.includes(f)) out.push(f);
  return out;
}

export function FieldsSection(props: {
  spec: TranslatorSpec;
  allFields: string[];
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
}) {
  const { spec, updateSpec } = props;

  const addField = (field: string) => {
    const id = uid();
    updateSpec((s) => {
      s.fields.push({ id, field, source: { kind: 'selector', selector: '', attribute: '' }, fallbacks: [], transforms: defaultTransforms(field), rules: [] });
    });
    // Start picking right away: the common case
    props.pickApi.start(id, 'single', (p) =>
      updateSpec((s) => {
        const m = s.fields.find((f) => f.id === id);
        if (m) m.source = { kind: 'selector', selector: p.candidates[0].selector, attribute: defaultAttribute(field, p) };
      }),
    );
  };

  return (
    <Section title={t.secFields} open badge={<span class="count">{spec.fields.length}</span>}>
      {spec.fields.map((m, i) => (
        <FieldRow key={m.id} m={m} index={i} {...props} />
      ))}
      <CustomCode kinds={['field']} />
      <select
        class="add"
        value=""
        onChange={(e) => {
          const v = (e.target as HTMLSelectElement).value;
          (e.target as HTMLSelectElement).value = '';
          if (v) addField(v);
        }}
      >
        <option value="">{t.addField}</option>
        {props.allFields.map((f) => <option value={f}>{fieldLabel(f)} ({f})</option>)}
      </select>
    </Section>
  );
}

function FieldRow(props: {
  m: FieldMapping;
  index: number;
  spec: TranslatorSpec;
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
}) {
  const { m, spec, updateSpec } = props;
  const result = props.evaluation?.fields.find((f) => f.id === m.id);
  const edit = (fn: (f: FieldMapping) => void) =>
    updateSpec((s) => {
      const f = s.fields.find((x) => x.id === m.id);
      if (f) fn(f);
    });

  // Which of the applicable item types can't take this field?
  const direct = useContext(CodeContext);
  // Code that picks the type itself: a field is fine when one of the types has it
  const own = direct && !spec.typeRules.length && direct.info.types.length > 1 ? direct.info.types : null;
  const types = own ?? [...new Set(variantsOf(spec).filter((v) => !m.rules.length || m.rules.includes(v.ruleId)).map((v) => v.itemType))];
  const invalid = types.filter((type) => !resolveField(type, m.field));
  const valid = invalid.length < types.length;

  return (
    <div class={`mapping ${valid ? '' : 'invalid'} ${result?.inactive ? 'inactive' : ''}`}>
      <div class="mapping-head">
        <strong>{fieldLabel(m.field)}</strong>
        <span class="mono hint">{m.field}</span>
        <span class="spacer" />
        <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.fields.splice(props.index, 1); })}>×</button>
      </div>
      <CodeRef id={m.id} />
      {!valid && <p class="hint bad">{t.unknownFieldForType}</p>}
      {valid && !own && invalid.length > 0 && <p class="hint">{t.notValidFor(invalid.map(itemTypeLabel).join(', '))}</p>}

      <ChainEditor
        chain={m}
        onChange={(c) => edit((f) => { f.source = c.source; f.fallbacks = c.fallbacks; f.transforms = c.transforms; })}
        pickKey={m.id}
        field={m.field}
        page={props.page}
        tabId={props.tabId}
        pickApi={props.pickApi}
        matches={result?.matches}
        allowAll
        allowTemplate
      />

      <label class="check small">
        <input
          type="checkbox"
          checked={!!m.condition}
          onChange={(e) =>
            edit((f) => {
              if ((e.target as HTMLInputElement).checked) f.condition = { source: emptySelector(), pattern: '', negate: false };
              else delete f.condition;
            })
          }
        />
        {t.onlyWhen}
      </label>
      {m.condition && (
        <div class="condition">
          <SourceEditor
            source={m.condition.source}
            onChange={(src) => edit((f) => { if (f.condition) f.condition.source = src; })}
            pickKey={`${m.id}:if`}
            page={props.page}
            tabId={props.tabId}
            pickApi={props.pickApi}
          />
          <div class="row">
            <select value={m.condition.negate ? 'not' : 'is'} onChange={(e) => edit((f) => { if (f.condition) f.condition.negate = (e.target as HTMLSelectElement).value === 'not'; })}>
              <option value="is">{t.condMatches}</option>
              <option value="not">{t.condNotMatches}</option>
            </select>
            <input class="mono" placeholder={t.pattern} value={m.condition.pattern} onInput={(e) => edit((f) => { if (f.condition) f.condition.pattern = (e.target as HTMLInputElement).value; })} />
          </div>
        </div>
      )}

      <RulesChips spec={spec} value={m.rules} onChange={(r) => edit((f) => { f.rules = r; })} />

      {result?.inactive ? (
        <div class="value empty">{t.inactiveHere}</div>
      ) : result?.skipped ? (
        <div class="value empty">{t.conditionNotMet}</div>
      ) : (
        <div class={`value ${result?.value ? '' : 'empty'}`}>
          {result?.error ? <span class="bad">{result.error}</span> : result?.value || t.empty}
        </div>
      )}
    </div>
  );
}

export function Transforms(props: { transforms: Transform[]; onChange: (t: Transform[]) => void; label?: string }) {
  const set = (i: number, patch: Partial<Transform>) => {
    const next = props.transforms.map((x, j) => (j === i ? ({ ...x, ...patch } as Transform) : x));
    props.onChange(next);
  };
  return (
    <div class="transforms">
      {props.transforms.map((tr, i) => (
        <div class={`transform ${tr.kind === 'map' ? 'wide' : ''}`}>
          <span class="chip">{TRANSFORMS.find((x) => x.kind === tr.kind)?.label()}</span>
          {(tr.kind === 'regex' || tr.kind === 'replace') && (
            <input class="mono" placeholder={t.pattern} value={tr.pattern} onInput={(e) => set(i, { pattern: (e.target as HTMLInputElement).value })} />
          )}
          {tr.kind === 'replace' && (
            <input class="mono" placeholder={t.replacement} value={tr.replacement} onInput={(e) => set(i, { replacement: (e.target as HTMLInputElement).value } as any)} />
          )}
          {(tr.kind === 'prefix' || tr.kind === 'suffix') && (
            <input placeholder={t.text} value={tr.value} onInput={(e) => set(i, { value: (e.target as HTMLInputElement).value } as any)} />
          )}
          {tr.kind === 'formatDate' && (
            <select value={tr.locale} onChange={(e) => set(i, { locale: (e.target as HTMLSelectElement).value } as any)}>
              <option value="nb">{t.localeNb}</option>
              <option value="en">{t.localeEn}</option>
            </select>
          )}
          <button type="button" class="icon" title={t.remove} onClick={() => props.onChange(props.transforms.filter((_, j) => j !== i))}>×</button>
          {tr.kind === 'map' && (
            <div class="table-editor">
              <div class="row">
                <input class="mono" title={t.tableName} placeholder={t.tableName} value={tr.name} onInput={(e) => set(i, { name: (e.target as HTMLInputElement).value } as any)} />
                <select value={tr.unmatched} onChange={(e) => set(i, { unmatched: (e.target as HTMLSelectElement).value } as any)}>
                  <option value="keep">{t.unmatchedKeep}</option>
                  <option value="empty">{t.unmatchedEmpty}</option>
                </select>
              </div>
              {/* Parsed when the text area loses focus, so typing is not interrupted */}
              <textarea
                key={`${i}:${tr.name}`}
                class="mono"
                rows={Math.min(8, Math.max(3, tr.entries.length + 1))}
                placeholder={t.tableEntries}
                title={t.tableEntries}
                defaultValue={entriesToText(tr.entries)}
                onChange={(e) => set(i, { entries: textToEntries((e.target as HTMLTextAreaElement).value) } as any)}
              />
            </div>
          )}
        </div>
      ))}
      <select
        class="add small"
        value=""
        onChange={(e) => {
          const kind = (e.target as HTMLSelectElement).value;
          (e.target as HTMLSelectElement).value = '';
          const def = TRANSFORMS.find((x) => x.kind === kind);
          if (def) props.onChange([...props.transforms, def.make()]);
        }}
      >
        <option value="">{props.label ?? t.addTransform}</option>
        {TRANSFORMS.map((x) => <option value={x.kind}>{x.label()}</option>)}
      </select>
    </div>
  );
}

// --- People -------------------------------------------------------------------------

const CREATOR_ATTRIBUTES = ['', 'content', 'title', 'alt', 'aria-label'];

/** "From": every matching element, or one value (label, meta tag, template …). */
export function ListFromSelect(props: { value: ListFrom; onChange: (v: ListFrom) => void }) {
  return (
    <Field label={t.listFrom}>
      <select value={props.value} onChange={(e) => props.onChange((e.target as HTMLSelectElement).value as ListFrom)}>
        <option value="elements">{t.fromElements}</option>
        <option value="value">{t.fromValue}</option>
      </select>
    </Field>
  );
}

export function CreatorsSection(props: {
  spec: TranslatorSpec;
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
  creatorTypes: string[];
}) {
  const { spec, updateSpec, pickApi } = props;
  const edit = (id: string, fn: (c: CreatorMapping) => void) =>
    updateSpec((s) => {
      const c = s.creators.find((x) => x.id === id);
      if (c) fn(c);
    });

  const add = () => {
    const creator = newCreator({ creatorType: props.creatorTypes.includes('author') ? 'author' : props.creatorTypes[0] });
    updateSpec((s) => {
      s.creators.push(creator);
    });
    pickApi.start(creator.id, 'similar', (p) =>
      edit(creator.id, (c) => {
        c.selector = p.candidates[0].selector;
        if (p.tag === 'meta') c.attribute = 'content';
      }),
    );
  };

  const names = props.evaluation?.item.creators ?? [];
  return (
    <Section title={t.secCreators} open={spec.creators.length > 0} badge={<span class="count">{names.length}</span>}>
      {spec.creators.map((c, i) => (
        <div class="mapping" key={c.id}>
          <div class="mapping-head">
            <select value={c.creatorType} onChange={(e) => edit(c.id, (x) => { x.creatorType = (e.target as HTMLSelectElement).value; })}>
              {[...new Set([...props.creatorTypes, c.creatorType])].map((ct) => <option value={ct}>{creatorTypeLabel(ct)}</option>)}
            </select>
            <span class="spacer" />
            <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.creators.splice(i, 1); })}>×</button>
          </div>
          <CodeRef id={c.id} />
          <ListFromSelect value={c.from} onChange={(v) => edit(c.id, (x) => { x.from = v; })} />
          {c.from === 'value' ? (
            <SourceEditor
              source={c.value}
              onChange={(src) => edit(c.id, (x) => { x.value = src; })}
              pickKey={c.id}
              page={props.page}
              tabId={props.tabId}
              pickApi={pickApi}
              allowTemplate
            />
          ) : (
            <>
              <div class="row">
                <SelectorInput
                  value={c.selector}
                  tabId={props.tabId}
                  count={props.evaluation?.creatorMatches[c.id]}
                  picking={pickApi.picking === c.id}
                  onInput={(v) => edit(c.id, (x) => { x.selector = v; })}
                  onPick={() =>
                    pickApi.start(c.id, 'similar', (p) =>
                      edit(c.id, (x) => {
                        x.selector = p.candidates[0].selector;
                        if (p.tag === 'meta') x.attribute = 'content';
                      }),
                    )
                  }
                />
                <select class="attr" title={t.readAttr} value={c.attribute} onChange={(e) => edit(c.id, (x) => { x.attribute = (e.target as HTMLSelectElement).value; })}>
                  {[...new Set([...CREATOR_ATTRIBUTES, c.attribute])].map((a) => <option value={a}>{a || t.attrText}</option>)}
                </select>
              </div>
              <Alternatives candidates={pickApi.lastPick[c.id]?.candidates} current={c.selector} tabId={props.tabId} onChoose={(sel) => edit(c.id, (x) => { x.selector = sel; })} />
            </>
          )}
          <div class="row">
            <Field label={t.nameFormat}>
              <select value={c.nameFormat} onChange={(e) => edit(c.id, (x) => { x.nameFormat = (e.target as HTMLSelectElement).value as NameFormat; })}>
                <option value="firstLast">{t.nfFirstLast}</option>
                <option value="lastFirst">{t.nfLastFirst}</option>
                <option value="single">{t.nfSingle}</option>
              </select>
            </Field>
            <Field label={t.splitOn}>
              <input class="mono" placeholder=",|;|\band\b" value={c.split} onInput={(e) => edit(c.id, (x) => { x.split = (e.target as HTMLInputElement).value; })} />
            </Field>
          </div>
          <Transforms transforms={c.transforms} onChange={(ts) => edit(c.id, (x) => { x.transforms = ts; })} label={t.eachCleanup} />
          <RulesChips spec={spec} value={c.rules} onChange={(r) => edit(c.id, (x) => { x.rules = r; })} />
          <div class="value">
            {names
              .filter((n) => n.creatorType === c.creatorType)
              .map((n) => (n.fieldMode ? n.lastName : `${n.lastName}, ${n.firstName}`))
              .join(' · ') || t.empty}
          </div>
        </div>
      ))}
      <CustomCode kinds={['creators']} />
      <button type="button" onClick={add}>+ {t.addCreator}</button>
    </Section>
  );
}
