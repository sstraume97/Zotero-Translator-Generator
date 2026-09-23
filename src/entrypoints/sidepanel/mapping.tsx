// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Field and creator mapping sections of the side panel.

import type { Evaluation } from '@/lib/evaluate';
import { t } from '@/lib/i18n';
import type { PageInfo, PickedElement } from '@/lib/messages';
import { uid, type CreatorMapping, type FieldMapping, type NameFormat, type Transform, type TranslatorSpec } from '@/lib/model';
import { creatorTypeLabel, fieldLabel } from '@/lib/schema';
import { Alternatives, Field, Section, SelectorInput } from './components';
import type { PickApi } from './App';

type UpdateSpec = (fn: (s: TranslatorSpec) => void) => void;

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
];

/** Sensible transforms for a field, added automatically when it is created. */
function defaultTransforms(field: string): Transform[] {
  if (/^(date|dateDecided|dateEnacted|issueDate|filingDate|accessDate)$/.test(field)) return [{ kind: 'date' }];
  if (field === 'DOI') return [{ kind: 'doi' }];
  if (field === 'ISBN') return [{ kind: 'isbn' }];
  if (field === 'ISSN') return [{ kind: 'issn' }];
  return [];
}

function defaultAttribute(field: string, p: PickedElement): string {
  const has = (a: string) => p.attributes.some((x) => x.name === a);
  if (p.tag === 'meta') return 'content';
  if (has('datetime')) return 'datetime';
  if (p.tag === 'img') return 'src';
  if (field === 'url' && has('href')) return 'href';
  return '';
}

type SourceUi = 'selector' | 'meta' | 'constant' | 'url';

function sourceUi(m: FieldMapping): SourceUi {
  if (m.source.kind === 'selector') return m.source.selector.startsWith('meta[') ? 'meta' : 'selector';
  return m.source.kind;
}

export function FieldsSection(props: {
  spec: TranslatorSpec;
  itemFields: string[];
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
}) {
  const { spec, updateSpec } = props;
  const used = new Set(spec.fields.map((f) => f.field));
  const available = props.itemFields.filter((f) => !used.has(f));

  const addField = (field: string) => {
    const id = uid();
    updateSpec((s) => {
      s.fields.push({ id, field, source: { kind: 'selector', selector: '', attribute: '' }, transforms: defaultTransforms(field) });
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
        <FieldRow
          key={m.id}
          m={m}
          index={i}
          valid={props.itemFields.includes(m.field) || m.field === 'url'}
          {...props}
        />
      ))}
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
        {available.map((f) => <option value={f}>{fieldLabel(f)} ({f})</option>)}
      </select>
    </Section>
  );
}

function FieldRow(props: {
  m: FieldMapping;
  index: number;
  valid: boolean;
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
}) {
  const { m, updateSpec, pickApi } = props;
  const result = props.evaluation?.fields.find((f) => f.id === m.id);
  const edit = (fn: (f: FieldMapping) => void) =>
    updateSpec((s) => {
      const f = s.fields.find((x) => x.id === m.id);
      if (f) fn(f);
    });
  const ui = sourceUi(m);
  const picked = pickApi.lastPick[m.id];
  const attrOptions = [...new Set([...ATTRIBUTES, ...(picked?.attributes.map((a) => a.name) ?? []), m.source.kind === 'selector' ? m.source.attribute : ''])];

  return (
    <div class={`mapping ${props.valid ? '' : 'invalid'}`}>
      <div class="mapping-head">
        <strong>{fieldLabel(m.field)}</strong>
        <span class="mono hint">{m.field}</span>
        <span class="spacer" />
        <select
          value={ui}
          onChange={(e) => {
            const v = (e.target as HTMLSelectElement).value as SourceUi;
            edit((f) => {
              if (v === 'constant') f.source = { kind: 'constant', value: '' };
              else if (v === 'url') f.source = { kind: 'url' };
              // A meta source is a `meta[...]` selector; start with the first tag on the page
              else if (v === 'meta') f.source = { kind: 'selector', selector: props.page?.meta[0]?.selector ?? 'meta[name=""]', attribute: 'content' };
              else f.source = { kind: 'selector', selector: '', attribute: '' };
            });
          }}
        >
          <option value="selector">{t.sourceSelector}</option>
          <option value="meta">{t.sourceMeta}</option>
          <option value="constant">{t.sourceConstant}</option>
          <option value="url">{t.sourceUrl}</option>
        </select>
        <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.fields.splice(props.index, 1); })}>×</button>
      </div>
      {!props.valid && <p class="hint bad">{t.unknownFieldForType}</p>}

      {m.source.kind === 'selector' && ui === 'meta' && (
        <select
          value={m.source.selector}
          onChange={(e) => edit((f) => { f.source = { kind: 'selector', selector: (e.target as HTMLSelectElement).value, attribute: 'content' }; })}
        >
          <option value="">{t.chooseMeta}</option>
          {m.source.selector && !props.page?.meta.some((x) => x.selector === (m.source as any).selector) && (
            <option value={m.source.selector}>{m.source.selector}</option>
          )}
          {props.page?.meta.map((x) => <option value={x.selector}>{x.key}: {x.value.slice(0, 50)}</option>)}
        </select>
      )}

      {m.source.kind === 'selector' && ui === 'selector' && (
        <>
          <div class="row">
            <SelectorInput
              value={m.source.selector}
              tabId={props.tabId}
              count={result?.matches}
              picking={pickApi.picking === m.id}
              onInput={(v) => edit((f) => { if (f.source.kind === 'selector') f.source.selector = v; })}
              onPick={() =>
                pickApi.start(m.id, 'single', (p) =>
                  edit((f) => { f.source = { kind: 'selector', selector: p.candidates[0].selector, attribute: defaultAttribute(f.field, p) }; }),
                )
              }
            />
            <select
              class="attr"
              title={t.attribute}
              value={m.source.attribute}
              onChange={(e) => {
                let v = (e.target as HTMLSelectElement).value;
                if (v === '*') v = prompt(t.attrOther) ?? '';
                edit((f) => { if (f.source.kind === 'selector') f.source.attribute = v; });
              }}
            >
              {attrOptions.map((a) => <option value={a}>{a || t.attrText}</option>)}
              <option value="*">{t.attrOther}</option>
            </select>
          </div>
          <Alternatives
            candidates={picked?.candidates}
            current={m.source.selector}
            tabId={props.tabId}
            onChoose={(sel) => edit((f) => { if (f.source.kind === 'selector') f.source.selector = sel; })}
          />
        </>
      )}

      {m.source.kind === 'constant' && (
        <input value={m.source.value} placeholder={t.value} onInput={(e) => edit((f) => { if (f.source.kind === 'constant') f.source.value = (e.target as HTMLInputElement).value; })} />
      )}

      <Transforms transforms={m.transforms} onChange={(ts) => edit((f) => { f.transforms = ts; })} />

      <div class={`value ${result?.value ? '' : 'empty'}`}>
        {result?.error ? <span class="bad">{result.error}</span> : result?.value || t.empty}
      </div>
    </div>
  );
}

function Transforms(props: { transforms: Transform[]; onChange: (t: Transform[]) => void }) {
  const set = (i: number, patch: Partial<Transform>) => {
    const next = props.transforms.map((x, j) => (j === i ? ({ ...x, ...patch } as Transform) : x));
    props.onChange(next);
  };
  return (
    <div class="transforms">
      {props.transforms.map((tr, i) => (
        <div class="transform">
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
          <button type="button" class="icon" title={t.remove} onClick={() => props.onChange(props.transforms.filter((_, j) => j !== i))}>×</button>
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
        <option value="">{t.addTransform}</option>
        {TRANSFORMS.map((x) => <option value={x.kind}>{x.label()}</option>)}
      </select>
    </div>
  );
}

export function CreatorsSection(props: {
  spec: TranslatorSpec;
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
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
    const id = uid();
    const creatorType = props.creatorTypes.includes('author') ? 'author' : props.creatorTypes[0];
    updateSpec((s) => {
      s.creators.push({ id, creatorType, selector: '', split: '', nameFormat: 'firstLast' });
    });
    pickApi.start(id, 'similar', (p) => edit(id, (c) => { c.selector = p.candidates[0].selector; }));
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
          <SelectorInput
            value={c.selector}
            tabId={props.tabId}
            count={props.evaluation?.creatorMatches[c.id]}
            picking={pickApi.picking === c.id}
            onInput={(v) => edit(c.id, (x) => { x.selector = v; })}
            onPick={() => pickApi.start(c.id, 'similar', (p) => edit(c.id, (x) => { x.selector = p.candidates[0].selector; }))}
          />
          <Alternatives candidates={pickApi.lastPick[c.id]?.candidates} current={c.selector} tabId={props.tabId} onChoose={(sel) => edit(c.id, (x) => { x.selector = sel; })} />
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
          <div class="value">
            {names
              .filter((n) => n.creatorType === c.creatorType)
              .map((n) => (n.fieldMode ? n.lastName : `${n.lastName}, ${n.firstName}`))
              .join(' · ') || t.empty}
          </div>
        </div>
      ))}
      <button type="button" onClick={add}>+ {t.addCreator}</button>
    </Section>
  );
}

