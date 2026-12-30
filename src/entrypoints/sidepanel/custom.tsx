// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// How the settings and the code refer to each other when the code is edited directly:
// where a setting is in the code, and which parts of the code no setting shows.

import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import { lineOf, type CodeInfo, type CustomBlock } from '@/lib/codeLinks';
import { t } from '@/lib/i18n';
import { fieldLabel } from '@/lib/schema';

export interface CodeApi {
  text: string;
  info: CodeInfo;
  /** Shows a place in the editor */
  show: (start: number, end: number) => void;
  /** Asks Claude Code to explain a part */
  explain: (block: CustomBlock) => void;
}

/** Set while the code is edited directly; null when it is generated from the settings. */
export const CodeContext = createContext<CodeApi | null>(null);

/** Under a setting: its line in the code, and the condition it stands under. */
export function CodeRef({ id }: { id: string }) {
  const api = useContext(CodeContext);
  if (!api) return null;
  const link = api.info.links.find((l) => l.id === id);
  if (!link) return api.info.locked.includes(id) ? <p class="hint">🔒 {t.lockedInCode}</p> : null;
  return (
    <p class="hint code-ref">
      <button type="button" class="link-button" title={t.showInCode} onClick={() => api.show(link.start, link.end)}>
        {t.line(lineOf(api.text, link.start))}
      </button>
      {link.context && <span class="mono" title={link.context}>{link.context}</span>}
    </p>
  );
}

/** The parts of the code of these kinds that no setting shows. */
export function CustomCode({ kinds }: { kinds: CustomBlock['kind'][] }) {
  const api = useContext(CodeContext);
  const blocks = api?.info.blocks.filter((b) => kinds.includes(b.kind)) ?? [];
  if (!api || !blocks.length) return null;
  const name = (b: CustomBlock) => (b.kind === 'field' ? fieldLabel(b.label) : b.kind === 'function' ? `${b.label}()` : t.customKinds[b.kind]);
  return (
    <details class="custom-code" open={blocks.length <= 3}>
      <summary>{t.customCode(blocks.length)}</summary>
      <ul>
        {blocks.map((b) => (
          <li key={`${b.kind}${b.start}`}>
            <div class="custom-head">
              <strong>{name(b)}</strong>
              <button type="button" class="link-button" title={t.showInCode} onClick={() => api.show(b.start, b.end)}>
                {t.line(lineOf(api.text, b.start))}
              </button>
              <span class="spacer" />
              <button type="button" class="link-button" title={t.explainTitle} onClick={() => api.explain(b)}>{t.explain}</button>
            </div>
            <code title={api.text.slice(b.start, b.end)}>{api.text.slice(b.start, b.end).replace(/\s+/g, ' ').slice(0, 160)}</code>
          </li>
        ))}
      </ul>
    </details>
  );
}
