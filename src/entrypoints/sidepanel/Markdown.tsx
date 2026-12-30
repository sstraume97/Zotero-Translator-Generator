// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The little Markdown that answers use: paragraphs, headings, lists, code, bold.
// Built as elements, never as HTML, so nothing in an answer can become markup.

import type { ComponentChildren } from 'preact';

function inline(text: string): ComponentChildren[] {
  return text.split(/(\*\*(?:`[^`]+`|[^*])+\*\*|`[^`]+`)/).map((part) =>
    /^`[^`]+`$/.test(part) ? <code>{part.slice(1, -1)}</code> : /^\*\*[\s\S]+\*\*$/.test(part) ? <strong>{inline(part.slice(2, -2))}</strong> : part,
  );
}

const ITEM = /^\s*(?:[-*]|\d+[.)])\s+/;

export function Markdown({ text }: { text: string }) {
  const out: ComponentChildren[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      out.push(<pre class="code">{code.join('\n')}</pre>);
    } else if (/^#{1,6}\s/.test(line)) {
      out.push(<p><strong>{inline(line.replace(/^#+\s+/, '').replace(/\*\*/g, ''))}</strong></p>);
      i++;
    } else if (ITEM.test(line)) {
      const items: string[] = [];
      const List = /^\s*\d/.test(line) ? 'ol' : 'ul';
      for (; i < lines.length && lines[i].trim() && !/^\s*```/.test(lines[i]); i++) {
        if (ITEM.test(lines[i])) items.push(lines[i].replace(ITEM, ''));
        else items[items.length - 1] += ` ${lines[i].trim()}`;
      }
      out.push(<List>{items.map((x) => <li>{inline(x)}</li>)}</List>);
    } else if (!line.trim()) {
      i++;
    } else {
      const para = [line];
      for (i++; i < lines.length && lines[i].trim() && !ITEM.test(lines[i]) && !/^(\s*```|#{1,6}\s)/.test(lines[i]); i++) para.push(lines[i]);
      out.push(<p>{inline(para.join(' '))}</p>);
    }
  }
  return <div class="markdown">{out}</div>;
}
