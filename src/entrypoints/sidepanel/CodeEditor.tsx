// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The code editor (CodeMirror), and the view where a suggested change is reviewed.

import { indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { setDiagnostics } from '@codemirror/lint';
import { unifiedMergeView } from '@codemirror/merge';
import { EditorState, RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, keymap, type DecorationSet } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'preact/hooks';
import type { CustomBlock } from '@/lib/codeLinks';
import { t } from '@/lib/i18n';

const theme = EditorView.theme({
  '&': { fontSize: '12px', backgroundColor: 'var(--bg-input)', color: 'var(--fg)', height: '100%' },
  '.cm-scroller': { fontFamily: "ui-monospace, 'Cascadia Mono', Consolas, monospace", lineHeight: '1.45' },
  '.cm-content': { caretColor: 'var(--fg)' },
  '.cm-cursor': { borderLeftColor: 'var(--fg)' },
  '.cm-gutters': { backgroundColor: 'var(--bg-soft)', color: 'var(--fg-muted)', borderRight: '1px solid var(--border)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--info) 10%, transparent)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--info) 30%, transparent)' },
  '.cm-panels': { backgroundColor: 'var(--bg-soft)', color: 'var(--fg)' },
  '.cm-panels button, .cm-panels .cm-textfield': { backgroundImage: 'none', backgroundColor: 'var(--bg-input)', color: 'var(--fg)', border: '1px solid var(--border)' },
  '.cm-panels input[type=text], .cm-panels input:not([type])': { width: 'auto' },
  '.cm-tooltip': { backgroundColor: 'var(--bg)', color: 'var(--fg)', border: '1px solid var(--border)' },
  '.cm-custom-code': { boxShadow: 'inset 3px 0 0 var(--warn)', backgroundColor: 'color-mix(in srgb, var(--warn) 9%, transparent)' },
});

const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.operatorKeyword, tags.controlKeyword], color: 'var(--code-keyword)' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: 'var(--code-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-number)' },
  { tag: tags.comment, color: 'var(--fg-muted)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--code-function)' },
]);

/** CodeMirror's own texts, in the panel's language. */
const phrases = () => EditorState.phrases.of(t.editorPhrases);

const common = (): Extension[] => [
  basicSetup,
  javascript(),
  syntaxHighlighting(colors),
  theme,
  phrases(),
  indentUnit.of('\t'),
  EditorState.tabSize.of(4),
  keymap.of([indentWithTab]),
];

const setCustom = StateEffect.define<CustomBlock[]>();

/** Marks the lines the settings don't show. */
const customField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setCustom)) continue;
      const builder = new RangeSetBuilder<Decoration>();
      const doc = tr.state.doc;
      const lines = new Set<number>();
      for (const b of e.value) {
        const last = doc.lineAt(Math.min(b.end, doc.length)).number;
        for (let n = doc.lineAt(Math.min(b.start, doc.length)).number; n <= last; n++) lines.add(n);
      }
      for (const n of [...lines].sort((a, b) => a - b)) builder.add(doc.line(n).from, doc.line(n).from, Decoration.line({ class: 'cm-custom-code' }));
      deco = builder.finish();
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export interface EditorTarget {
  start: number;
  end: number;
  /** Changes for every request, so the same place can be shown again */
  n: number;
}

/** CodeMirror stores line breaks as one character; the offsets of the code follow the file. */
const toEditor = (text: string, pos: number) => (text.includes('\r\n') ? pos - (text.slice(0, pos).match(/\r\n/g)?.length ?? 0) : pos);

export function CodeEditor(props: {
  value: string;
  onChange: (v: string) => void;
  blocks: CustomBlock[];
  error?: { message: string; pos: number };
  target: EditorTarget | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | undefined>(undefined);
  const latest = useRef(props);
  latest.current = props;
  /** Texts sent to the panel that have not come back as `value` yet */
  const sent = useRef<string[]>([]);
  /** The editor is being updated from the settings */
  const updating = useRef(false);
  const fromFile = (s: string) => s.replace(/\r\n/g, '\n');

  useEffect(() => {
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: fromFile(props.value),
        extensions: [
          common(),
          customField,
          EditorView.contentAttributes.of({ 'aria-label': t.secCode }),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged || updating.current) return;
            const text = u.state.doc.toString();
            const { value, onChange } = latest.current;
            const full = value.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
            sent.current.push(full);
            onChange(full);
          }),
        ],
      }),
    });
    return () => view.current?.destroy();
  }, []);

  useEffect(() => {
    const v = view.current!;
    // The panel may still be drawing an earlier keystroke; the editor is ahead then
    const i = sent.current.lastIndexOf(props.value);
    sent.current = sent.current.slice(i + 1);
    if (i !== -1 && sent.current.length) return;
    if (i === -1) sent.current = [];
    const next = fromFile(props.value);
    const old = v.state.doc.toString();
    if (next !== old) {
      // Replace only what differs, so the cursor and the undo history stay
      let from = 0;
      while (from < old.length && from < next.length && old[from] === next[from]) from++;
      let a = old.length;
      let b = next.length;
      while (a > from && b > from && old[a - 1] === next[b - 1]) a--, b--;
      updating.current = true;
      v.dispatch({ changes: { from, to: a, insert: next.slice(from, b) } });
      updating.current = false;
    }
    v.dispatch({ effects: setCustom.of(props.blocks.map((x) => ({ ...x, start: toEditor(props.value, x.start), end: toEditor(props.value, x.end) }))) });
    const at = props.error ? Math.min(toEditor(props.value, props.error.pos), v.state.doc.length) : 0;
    v.dispatch(setDiagnostics(v.state, props.error ? [{ from: at, to: Math.min(at + 1, v.state.doc.length), severity: 'error', message: props.error.message }] : []));
  }, [props.value, props.blocks, props.error?.message, props.error?.pos]);

  useEffect(() => {
    const v = view.current!;
    if (!props.target) return;
    const max = v.state.doc.length;
    const anchor = Math.min(toEditor(props.value, props.target.start), max);
    v.dispatch({ selection: { anchor, head: Math.min(toEditor(props.value, props.target.end), max) }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) });
    host.current!.scrollIntoView({ block: 'nearest' });
    v.focus();
  }, [props.target?.n]);

  return <div class="editor" ref={host} />;
}

/** A suggested change as a diff. Single parts can be turned down, and the new text can be edited. */
export function ReviewEditor(props: { before: string; after: string; onChange: (v: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const crlf = props.before.includes('\r\n');
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: props.after.replace(/\r\n/g, '\n'),
        extensions: [
          common(),
          unifiedMergeView({
            original: props.before.replace(/\r\n/g, '\n'),
            collapseUnchanged: { margin: 2, minSize: 6 },
            mergeControls: (type, action) => {
              const button = document.createElement('button');
              button.type = 'button';
              button.textContent = t.rejectPart;
              button.className = 'small';
              button.onmousedown = action;
              // Everything that is not turned down is used, so there is nothing to accept per part
              button.hidden = type === 'accept';
              return button;
            },
          }),
          EditorView.contentAttributes.of({ 'aria-label': t.suggestion }),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return;
            const text = u.state.doc.toString();
            props.onChange(crlf ? text.replace(/\n/g, '\r\n') : text);
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, [props.before, props.after]);
  return <div class="editor review" ref={host} />;
}
