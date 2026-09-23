// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// A minimal stand-in for Zotero's translator sandbox, enough to execute the code
// generate.ts produces against a happy-dom document and collect the saved items.

import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import * as ZU from '../src/lib/zu';
import { parseTranslatorFile } from '../src/lib/translatorFile';

export function loadDoc(fixture: string, url: string): Document {
  const html = readFileSync(new URL(`./fixtures/${fixture}`, import.meta.url), 'utf-8');
  const window = new Window({ url });
  window.document.write(html);
  return window.document as unknown as Document;
}

export interface RunOptions {
  /** Pages returned by requestDocument(url) */
  pages?: Record<string, Document>;
  /** Fields the mock Embedded Metadata translator fills in */
  emFields?: Record<string, unknown>;
}

export interface RunResult {
  detected: unknown;
  items: any[];
}

export async function runTranslator(file: string, doc: Document, url: string, opts: RunOptions = {}): Promise<RunResult> {
  const { code } = parseTranslatorFile(file);
  const items: any[] = [];

  class Item {
    itemType: string;
    creators: unknown[] = [];
    tags: unknown[] = [];
    notes: unknown[] = [];
    attachments: any[] = [];
    seeAlso: unknown[] = [];
    [k: string]: unknown;
    constructor(itemType: string) {
      this.itemType = itemType;
    }
    complete() {
      items.push(this);
    }
  }

  const text = (root: ParentNode, sel: string) => root.querySelector(sel)?.textContent?.trim() ?? '';
  const attr = (root: ParentNode, sel: string, a: string) => root.querySelector(sel)?.getAttribute(a) ?? '';

  const Zotero = {
    Item,
    debug: () => {},
    selectItems: async (obj: Record<string, string>) => obj,
    loadTranslator: (type: string) => {
      let handler: (obj: unknown, item: Item) => void = () => {};
      let emDoc: Document;
      return {
        setTranslator: () => {},
        setDocument: (d: Document) => (emDoc = d),
        setHandler: (_name: string, fn: typeof handler) => (handler = fn),
        getTranslatorObject: async () => {
          const em: any = { itemType: 'webpage' };
          em.doWeb = async (d: Document, u: string) => {
            const item = new Item(em.itemType);
            Object.assign(item, { title: d.title, url: u }, opts.emFields ?? {});
            item.attachments.push({ title: 'Snapshot', document: emDoc });
            handler(null, item);
          };
          return em;
        },
        translate: async () => {
          throw new Error(`translate() not mocked for ${type}`);
        },
      };
    },
  };

  const requestDocument = async (u: string) => {
    const page = opts.pages?.[u];
    if (!page) throw new Error(`No fixture for ${u}`);
    return page;
  };

  const utils = { ...ZU, strToISO: ZU.strToISO };
  const factory = new Function(
    'Zotero', 'Z', 'ZU', 'text', 'attr', 'requestDocument',
    `${code}\nreturn { detectWeb, doWeb };`,
  );
  const { detectWeb, doWeb } = factory(Zotero, Zotero, utils, text, attr, requestDocument);
  const detected = detectWeb(doc, url);
  if (detected) await doWeb(doc, url);
  return { detected, items };
}

/** Converts sandbox items to the test-case/preview shape. */
export function toPlain(item: any) {
  const out: any = {};
  for (const [k, v] of Object.entries(item)) {
    if (typeof v === 'function' || v === '' || v === undefined) continue;
    out[k] = v;
  }
  out.attachments = item.attachments.map((a: any) => {
    const mimeType = a.mimeType ?? (a.document ? 'text/html' : undefined);
    return { title: a.title, ...(mimeType ? { mimeType } : {}), ...(a.snapshot === false ? { snapshot: false } : {}) };
  });
  out.tags = item.tags.map((t: any) => (typeof t === 'string' ? { tag: t } : t));
  return out;
}
