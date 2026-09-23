// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Item type section: one type, or type rules that pick the type per page.

import type { Evaluation } from '@/lib/evaluate';
import { t } from '@/lib/i18n';
import type { PageInfo } from '@/lib/messages';
import { uid, type RuleCondition, type TranslatorSpec, type TypeRule } from '@/lib/model';
import { itemTypes } from '@/lib/schema';
import { Field, SelectorInput } from './components';
import { SourceEditor, type UpdateSpec } from './mapping';
import type { PickApi } from './App';

function TypeSelect(props: { value: string; onChange: (v: string) => void }) {
  return (
    <select value={props.value} onChange={(e) => props.onChange((e.target as HTMLSelectElement).value)}>
      {itemTypes().map((it) => <option value={it.id}>{it.label}</option>)}
    </select>
  );
}

function newCondition(kind: RuleCondition['kind'], page: PageInfo | null): RuleCondition {
  if (kind === 'url') return { kind: 'url', pattern: '' };
  if (kind === 'exists') return { kind: 'exists', selector: '' };
  return { kind: 'value', source: { kind: 'selector', selector: page?.meta[0]?.selector ?? '', attribute: 'content' }, pattern: '' };
}

export function ItemTypeControls(props: {
  spec: TranslatorSpec;
  updateSpec: UpdateSpec;
  evaluation: Evaluation | null;
  page: PageInfo | null;
  tabId?: number;
  pickApi: PickApi;
}) {
  const { spec, updateSpec } = props;
  const rulesMode = spec.typeRules.length > 0;
  const editRule = (id: string, fn: (r: TypeRule) => void) =>
    updateSpec((s) => {
      const r = s.typeRules.find((x) => x.id === id);
      if (r) fn(r);
    });
  const addRule = () =>
    updateSpec((s) => {
      s.typeRules.push({ id: uid(), name: '', itemType: s.itemType, condition: newCondition('value', props.page) });
    });
  const move = (i: number, d: number) =>
    updateSpec((s) => {
      const [r] = s.typeRules.splice(i, 1);
      s.typeRules.splice(i + d, 0, r);
    });

  return (
    <>
      <div class="radios">
        <label class="check">
          <input type="radio" checked={!rulesMode} onChange={() => updateSpec((s) => { s.typeRules = []; })} />
          {t.typeSingle}
        </label>
        <label class="check">
          <input type="radio" checked={rulesMode} onChange={() => !rulesMode && addRule()} />
          {t.typeRulesMode}
        </label>
      </div>

      {!rulesMode && (
        <Field label={t.itemType}>
          <TypeSelect value={spec.itemType} onChange={(v) => updateSpec((s) => { s.itemType = v; })} />
        </Field>
      )}

      {rulesMode && (
        <>
          <p class="hint">{t.typeRulesHint}</p>
          {spec.typeRules.map((r, i) => {
            const matches = props.evaluation?.variant === r.name && !!r.name;
            return (
              <div class={`mapping ${matches ? 'match' : ''}`} key={r.id}>
                <div class="mapping-head">
                  <input class="rule-name" value={r.name} placeholder={t.ruleName} onInput={(e) => editRule(r.id, (x) => { x.name = (e.target as HTMLInputElement).value; })} />
                  {matches && <span class="count good">{t.ruleMatches}</span>}
                  <span class="spacer" />
                  <button type="button" class="icon" title={t.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" class="icon" title={t.moveDown} disabled={i === spec.typeRules.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" class="icon" title={t.remove} onClick={() => updateSpec((s) => { s.typeRules.splice(i, 1); })}>×</button>
                </div>
                <Field label={t.itemType}>
                  <TypeSelect value={r.itemType} onChange={(v) => editRule(r.id, (x) => { x.itemType = v; })} />
                </Field>
                <select
                  value={r.condition.kind}
                  onChange={(e) => editRule(r.id, (x) => { x.condition = newCondition((e.target as HTMLSelectElement).value as RuleCondition['kind'], props.page); })}
                >
                  <option value="value">{t.condValue}</option>
                  <option value="url">{t.condUrl}</option>
                  <option value="exists">{t.condExists}</option>
                </select>
                {r.condition.kind === 'url' && (
                  <input
                    class="mono"
                    placeholder="/nou-\d{4}-\d+/"
                    value={r.condition.pattern}
                    onInput={(e) => editRule(r.id, (x) => { if (x.condition.kind === 'url') x.condition.pattern = (e.target as HTMLInputElement).value; })}
                  />
                )}
                {r.condition.kind === 'exists' && (
                  <SelectorInput
                    value={r.condition.selector}
                    tabId={props.tabId}
                    picking={props.pickApi.picking === r.id}
                    onInput={(v) => editRule(r.id, (x) => { if (x.condition.kind === 'exists') x.condition.selector = v; })}
                    onPick={() => props.pickApi.start(r.id, 'single', (p) => editRule(r.id, (x) => { if (x.condition.kind === 'exists') x.condition.selector = p.candidates[0].selector; }))}
                  />
                )}
                {r.condition.kind === 'value' && (
                  <>
                    <SourceEditor
                      source={r.condition.source}
                      onChange={(src) => editRule(r.id, (x) => { if (x.condition.kind === 'value') x.condition.source = src; })}
                      pickKey={r.id}
                      page={props.page}
                      tabId={props.tabId}
                      pickApi={props.pickApi}
                    />
                    <input
                      class="mono"
                      placeholder={`${t.pattern2}: ^(nou|proposisjon)$`}
                      value={r.condition.pattern}
                      onInput={(e) => editRule(r.id, (x) => { if (x.condition.kind === 'value') x.condition.pattern = (e.target as HTMLInputElement).value; })}
                    />
                  </>
                )}
              </div>
            );
          })}
          <button type="button" onClick={addRule}>{t.addRule}</button>
          <div class="row">
            <Field label={t.unmatched}>
              <select value={spec.ruleFallback} onChange={(e) => updateSpec((s) => { s.ruleFallback = (e.target as HTMLSelectElement).value as TranslatorSpec['ruleFallback']; })}>
                <option value="default">{t.fallbackDefault}</option>
                <option value="none">{t.fallbackNone}</option>
              </select>
            </Field>
            <Field label={t.defaultItemType}>
              <TypeSelect value={spec.itemType} onChange={(v) => updateSpec((s) => { s.itemType = v; })} />
            </Field>
          </div>
          {props.evaluation && <p class="hint">{t.thisPage}: {t.variantOnPage(props.evaluation.variant ?? '')}</p>}
        </>
      )}
    </>
  );
}
