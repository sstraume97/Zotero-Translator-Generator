// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Small shared UI pieces for the side panel.

import type { ComponentChildren } from 'preact';
import { t } from '@/lib/i18n';
import { highlight } from './tab';

export function Section(props: { title: string; open?: boolean; badge?: ComponentChildren; children: ComponentChildren }) {
  return (
    <details class="section" open={props.open}>
      <summary>
        <span>{props.title}</span>
        {props.badge}
      </summary>
      <div class="section-body">{props.children}</div>
    </details>
  );
}

export function Field(props: { label: string; hint?: ComponentChildren; children: ComponentChildren }) {
  return (
    <label class="field">
      <span class="field-label">{props.label}</span>
      {props.children}
      {props.hint && <span class="hint">{props.hint}</span>}
    </label>
  );
}

export function Count(props: { n: number | null | undefined }) {
  if (props.n === null || props.n === undefined) return null;
  return <span class={`count ${props.n === 0 ? 'zero' : ''}`}>{t.matches(props.n)}</span>;
}

export function SelectorInput(props: {
  value: string;
  onInput: (v: string) => void;
  onPick: () => void;
  picking: boolean;
  tabId?: number;
  count?: number | null;
  placeholder?: string;
}) {
  const hl = (on: boolean) => highlight(props.tabId, on ? props.value : '');
  return (
    <div class="selector-input" onMouseEnter={() => hl(true)} onMouseLeave={() => hl(false)}>
      <input
        class="mono"
        value={props.value}
        placeholder={props.placeholder ?? t.selector}
        spellcheck={false}
        onInput={(e) => props.onInput((e.target as HTMLInputElement).value)}
        onFocus={() => hl(true)}
        onBlur={() => hl(false)}
      />
      <button type="button" class={`icon ${props.picking ? 'active' : ''}`} title={t.pick} onClick={props.onPick}>
        ⌖
      </button>
      {props.value && <Count n={props.count} />}
    </div>
  );
}

export function Alternatives(props: { candidates?: { selector: string; matches: number }[]; current: string; onChoose: (s: string) => void; tabId?: number }) {
  const list = props.candidates?.filter((c) => c.selector !== props.current);
  if (!list?.length) return null;
  return (
    <div class="alternatives">
      <span class="hint">{t.alternatives}:</span>
      {list.map((c) => (
        <button
          type="button"
          class="chip mono"
          title={t.matches(c.matches)}
          onMouseEnter={() => highlight(props.tabId, c.selector)}
          onMouseLeave={() => highlight(props.tabId, '')}
          onClick={() => props.onChoose(c.selector)}
        >
          {c.selector} <small>({c.matches})</small>
        </button>
      ))}
    </div>
  );
}
