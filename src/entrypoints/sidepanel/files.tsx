// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Tags, notes and attachments (snapshot + list of files and links).

import type { Evaluation } from '@/lib/evaluate';
import { t } from '@/lib/i18n';
import type { PageInfo } from '@/lib/messages';
import { emptySelector, FILE_KINDS, newFileAttachment, uid, type FileAttachment, type FileKind, type NoteMapping, type TranslatorSpec } from '@/lib/model';
import { Alternatives, Field, Section, SelectorInput } from './components';
import { ChainEditor, ListFromSelect, RulesChips, SourceEditor, Transforms, type UpdateSpec } from './mapping';
import type { PickApi } from './App';
import { CodeRef, CustomCode } from './custom';

const TEXT_ATTRIBUTES = ['', 'content', 'title', 'alt'];
const URL_ATTRIBUTES = ['', 'src', 'content', 'data-href', 'data-url'];

export function TagsSection(props: { spec: TranslatorSpec; updateSpec: UpdateSpec; evaluation: Evaluation | null; page: PageInfo | null; tabId?: number; pickApi: PickApi }) {
  const { spec, updateSpec, pickApi } = props;
  const tags = spec.tags;
  const active = tags.from === 'value' ? tags.value.kind !== 'selector' || !!tags.value.selector : !!tags.selector;
  return (
    <Section title={t.secTags} badge={active ? <span class="count">{props.evaluation?.item.tags.length ?? 0}</span> : null}>
      <CodeRef id="tags" />
      <CustomCode kinds={['tags']} />
      <ListFromSelect value={tags.from} onChange={(v) => updateSpec((s) => { s.tags.from = v; })} />
      {tags.from === 'value' ? (
        <SourceEditor
          source={tags.value}
          onChange={(src) => updateSpec((s) => { s.tags.value = src; })}
          pickKey="tags"
          page={props.page}
          tabId={props.tabId}
          pickApi={pickApi}
          allowTemplate
        />
      ) : (
        <>
          <Field label={t.tagSelector}>
            <div class="row">
              <SelectorInput
                value={tags.selector}
                tabId={props.tabId}
                count={props.evaluation?.tagMatches}
                picking={pickApi.picking === 'tags'}
                onInput={(v) => updateSpec((s) => { s.tags.selector = v; })}
                onPick={() =>
                  pickApi.start('tags', 'similar', (p) =>
                    updateSpec((s) => {
                      s.tags.selector = p.candidates[0].selector;
                      if (p.tag === 'meta') s.tags.attribute = 'content';
                    }),
                  )
                }
              />
              <select class="attr" title={t.readAttr} value={tags.attribute} onChange={(e) => updateSpec((s) => { s.tags.attribute = (e.target as HTMLSelectElement).value; })}>
                {[...new Set([...TEXT_ATTRIBUTES, tags.attribute])].map((a) => <option value={a}>{a || t.attrText}</option>)}
              </select>
            </div>
          </Field>
          <Alternatives candidates={pickApi.lastPick.tags?.candidates} current={tags.selector} tabId={props.tabId} onChoose={(sel) => updateSpec((s) => { s.tags.selector = sel; })} />
        </>
      )}
      <Field label={t.splitOn}>
        <input class="mono" placeholder=",|;" value={tags.split} onInput={(e) => updateSpec((s) => { s.tags.split = (e.target as HTMLInputElement).value; })} />
      </Field>
      <Transforms transforms={tags.transforms} onChange={(ts) => updateSpec((s) => { s.tags.transforms = ts; })} label={t.eachCleanup} />
      {props.evaluation && props.evaluation.item.tags.length > 0 && (
        <div class="value">{props.evaluation.item.tags.map((x) => x.tag).join(' · ')}</div>
      )}
    </Section>
  );
}

export function NotesSection(props: { spec: TranslatorSpec; updateSpec: UpdateSpec; evaluation: Evaluation | null; page: PageInfo | null; tabId?: number; pickApi: PickApi }) {
  const { spec, updateSpec } = props;
  const edit = (id: string, fn: (n: NoteMapping) => void) =>
    updateSpec((s) => {
      const n = s.notes.find((x) => x.id === id);
      if (n) fn(n);
    });
  const add = () => {
    const note: NoteMapping = { id: uid(), title: '', source: emptySelector(), fallbacks: [], transforms: [], rules: [] };
    updateSpec((s) => { s.notes.push(note); });
    props.pickApi.start(note.id, 'single', (p) => edit(note.id, (n) => { n.source = { kind: 'selector', selector: p.candidates[0].selector, attribute: '' }; }));
  };
  const count = props.evaluation?.item.notes.length ?? 0;
  return (
    <Section title={t.secNotes} open={spec.notes.length > 0} badge={spec.notes.length ? <span class="count">{count}</span> : null}>
      {spec.notes.length === 0 && <p class="hint">{t.noNotes}</p>}
      {spec.notes.map((n, i) => {
        const text = props.evaluation?.notes[n.id];
        return (
          <div class="mapping" key={n.id}>
            <div class="mapping-head">
              <input value={n.title} placeholder={t.noteTitle} onInput={(e) => edit(n.id, (x) => { x.title = (e.target as HTMLInputElement).value; })} />
              <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.notes.splice(i, 1); })}>×</button>
            </div>
            <CodeRef id={n.id} />
            <ChainEditor
              chain={n}
              onChange={(c) => edit(n.id, (x) => { x.source = c.source; x.fallbacks = c.fallbacks; x.transforms = c.transforms; })}
              pickKey={n.id}
              page={props.page}
              tabId={props.tabId}
              pickApi={props.pickApi}
              allowAll
              allowTemplate
            />
            <RulesChips spec={spec} value={n.rules} onChange={(r) => edit(n.id, (x) => { x.rules = r; })} />
            <div class={`value note ${text ? '' : 'empty'}`}>{text || t.empty}</div>
          </div>
        );
      })}
      <CustomCode kinds={['notes']} />
      <button type="button" onClick={add}>{t.addNote}</button>
    </Section>
  );
}

export function AttachmentsSection(props: { spec: TranslatorSpec; updateSpec: UpdateSpec; evaluation: Evaluation | null; tabId?: number; pickApi: PickApi }) {
  const { spec, updateSpec, pickApi } = props;
  const edit = (id: string, fn: (f: FileAttachment) => void) =>
    updateSpec((s) => {
      const f = s.attachments.files.find((x) => x.id === id);
      if (f) fn(f);
    });
  const add = () => {
    const f = newFileAttachment({ titleFrom: 'text' });
    updateSpec((s) => { s.attachments.files.push(f); });
    pickApi.start(f.id, 'similar', (p) =>
      edit(f.id, (x) => {
        x.selector = p.candidates[0].selector;
        if (p.tag === 'meta') x.attribute = 'content';
      }),
    );
  };
  const total = Object.values(props.evaluation?.fileMatches ?? {}).reduce((n, list) => n + list.length, 0);

  return (
    <Section title={t.secAttachments} badge={<span class="count">{total + (spec.attachments.snapshot ? 1 : 0)}</span>}>
      <label class="check">
        <input type="checkbox" checked={spec.attachments.snapshot} onChange={(e) => updateSpec((s) => { s.attachments.snapshot = (e.target as HTMLInputElement).checked; })} />
        {t.snapshot}
      </label>
      <p class="field-label">{t.files}</p>
      {spec.attachments.files.map((f, i) => {
        const found = props.evaluation?.fileMatches[f.id] ?? [];
        const ext = FILE_KINDS[f.kind].extensions;
        return (
          <div class="mapping" key={f.id}>
            <div class="mapping-head">
              <select value={f.kind} onChange={(e) => edit(f.id, (x) => { x.kind = (e.target as HTMLSelectElement).value as FileKind; })}>
                {(Object.keys(FILE_KINDS) as FileKind[]).map((k) => <option value={k}>{t.fileKinds[k]}</option>)}
              </select>
              <select value={f.all ? 'all' : 'first'} onChange={(e) => edit(f.id, (x) => { x.all = (e.target as HTMLSelectElement).value === 'all'; })}>
                <option value="first">{t.fileFirst}</option>
                <option value="all">{t.fileAll}</option>
              </select>
              <span class="spacer" />
              <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.attachments.files.splice(i, 1); })}>×</button>
            </div>
            <CodeRef id={f.id} />
            <div class="row">
              <SelectorInput
                value={f.selector}
                tabId={props.tabId}
                count={f.selector ? found.length : null}
                picking={pickApi.picking === f.id}
                onInput={(v) => edit(f.id, (x) => { x.selector = v; })}
                onPick={() =>
                  pickApi.start(f.id, f.all ? 'similar' : 'single', (p) =>
                    edit(f.id, (x) => {
                      x.selector = p.candidates[0].selector;
                      if (p.tag === 'meta') x.attribute = 'content';
                    }),
                  )
                }
              />
              <select class="attr" title={t.fileAttr} value={f.attribute} onChange={(e) => edit(f.id, (x) => { x.attribute = (e.target as HTMLSelectElement).value; })}>
                {[...new Set([...URL_ATTRIBUTES, f.attribute])].map((a) => <option value={a}>{a || 'href'}</option>)}
              </select>
            </div>
            <Alternatives candidates={pickApi.lastPick[f.id]?.candidates} current={f.selector} tabId={props.tabId} onChoose={(sel) => edit(f.id, (x) => { x.selector = sel; })} />
            <Field label={t.urlFilter}>
              <div class="selector-input">
                <input class="mono" placeholder="\.pdf$" value={f.urlFilter} onInput={(e) => edit(f.id, (x) => { x.urlFilter = (e.target as HTMLInputElement).value; })} />
                {ext && (
                  <button type="button" onClick={() => edit(f.id, (x) => { x.urlFilter = `\\.${ext}$`; })}>
                    {t.filterFromKind}
                  </button>
                )}
              </div>
            </Field>
            <select value={f.titleFrom} onChange={(e) => edit(f.id, (x) => { x.titleFrom = (e.target as HTMLSelectElement).value as FileAttachment['titleFrom']; })}>
              <option value="text">{t.titleFromText}</option>
              <option value="fixed">{t.titleFixed}</option>
            </select>
            <Field label={f.titleFrom === 'text' ? t.fileTitle : t.titleFixed}>
              <input value={f.title} placeholder={FILE_KINDS[f.kind].title} onInput={(e) => edit(f.id, (x) => { x.title = (e.target as HTMLInputElement).value; })} />
            </Field>
            <RulesChips spec={spec} value={f.rules} onChange={(r) => edit(f.id, (x) => { x.rules = r; })} />
            {found.length > 0 && (
              <ul class="results">
                {found.map((x) => <li title={x.url}>{x.title} <span class="hint mono">{x.url.split('/').pop()}</span></li>)}
              </ul>
            )}
          </div>
        );
      })}
      <CustomCode kinds={['attachments']} />
      <button type="button" onClick={add}>{t.addFile}</button>
    </Section>
  );
}
