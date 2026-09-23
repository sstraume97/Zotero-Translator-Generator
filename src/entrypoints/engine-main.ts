// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The engine page's script: runs a translator on a copy of a web page with Zotero's
// own translation architecture (zotero/translate), and compares the result with a
// test case the way Zotero's translator tester does. public/engine.html loads
// Zotero's scripts before this one; this file supplies the parts a consumer of
// zotero/translate must implement (HTTP, translator lookup, item saving).
//
// The page runs sandboxed, so network requests and translators that are not bundled
// are fetched by the side panel (see src/lib/engine.ts).

import type {
  EngineResult,
  EngineToPanel,
  HttpResponse,
  PanelToEngine,
  RunRequest,
  TestOutcome,
  TranslatorResponse,
} from '@/lib/engineProtocol';
import type { TestCase } from '@/lib/generator';

declare const Zotero: any;
declare const ZOTERO_SCHEMA: unknown;
declare const ZOTERO_DATE_FORMATS: unknown;
declare const ZOTERO_BUNDLED_TRANSLATORS: Record<string, string>;
declare const ZOTERO_VERSIONS: Record<string, unknown>;

// zotero/translate's tester allows 15 s; requests through the panel add some time
const RUN_TIMEOUT = 45000;

const post = (msg: EngineToPanel) => parent.postMessage(msg, '*');

// --- requests answered by the panel -------------------------------------------

let nextReqId = 1;
const pending = new Map<number, (msg: any) => void>();

function ask<T>(msg: EngineToPanel): Promise<T> {
  return new Promise((resolve) => {
    pending.set((msg as { reqId: number }).reqId, resolve);
    post(msg);
  });
}

// --- documents ------------------------------------------------------------------

/** Adds `location` to a parsed document, like zotero/translate's example and Zotero.HTTP.wrapDocument. */
function wrapDocument(doc: Document, url: string): Document {
  const location = new URL(url);
  const wrapped: Document = new Proxy(doc, {
    get(target, prop) {
      if (prop === 'location') return location;
      if (prop === 'evaluate') {
        // document.evaluate() rejects the proxy as context node
        return (...args: any[]) => {
          if (args[1] === wrapped) args[1] = target;
          return (target.evaluate as any)(...args);
        };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return wrapped;
}

function parseDocument(text: string, url: string, contentType = 'text/html'): Document {
  const xml = /xml/i.test(contentType) && !/html/i.test(contentType);
  const doc = new DOMParser().parseFromString(text, xml ? 'application/xml' : 'text/html');
  if (!xml) {
    // Resolve relative links against the page's address, as in the browser
    let base = doc.querySelector('base[href]');
    let href = url;
    try {
      href = new URL(base?.getAttribute('href') ?? '', url).href;
    } catch {
      /* keep the page address */
    }
    if (!base) {
      base = doc.createElement('base');
      (doc.head ?? doc.documentElement).prepend(base);
    }
    base.setAttribute('href', href);
  }
  return wrapDocument(doc, url);
}

function decode(body: ArrayBuffer, contentType: string, charset?: string | null): string {
  let cs = charset || /charset=["']?([^;"'\s]+)/i.exec(contentType)?.[1];
  if (!cs && /html/i.test(contentType)) {
    const head = new TextDecoder('latin1').decode(body.slice(0, 2048));
    cs = /<meta[^>]+charset=["']?([^"'\s/>;]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(cs || 'utf-8').decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

// --- translators ------------------------------------------------------------------

function makeTranslator(code: string) {
  const m = Zotero.Repo.infoRe.exec(code);
  if (!m) throw new Error('The translator has no metadata (JSON header)');
  return new Zotero.Translator({ ...JSON.parse(m[0]), code });
}

const translators = new Map<string, any>();

/** Translator lookup for translators the code loads with Zotero.loadTranslator(). */
const provider = {
  async get(id: string) {
    if (!translators.has(id)) {
      let code: string | null = ZOTERO_BUNDLED_TRANSLATORS[id] ?? null;
      if (!code) code = (await ask<TranslatorResponse>({ type: 'getTranslator', reqId: nextReqId++, translatorID: id })).code;
      translators.set(id, code ? makeTranslator(code) : false);
    }
    return translators.get(id);
  },
  getCodeForTranslator: (translator: { code: string }) => Zotero.Promise.resolve(translator.code),
  getAllForType: async () => [],
  getWebTranslatorsForLocation: async () => [[], []],
};

// --- running ----------------------------------------------------------------------

let log: string[] = [];

/** Zotero's Test class from its translator tester; loaded at start-up, as it needs the Zotero global */
let Test: any;

const errorText = (e: any) => (e instanceof Error ? e.message : typeof e == 'string' ? e : String(e?.message ?? e));

async function run(req: RunRequest): Promise<EngineResult> {
  log = [];
  const result: EngineResult = { targetMatches: false, detected: false, items: [], log };
  let raw: any[] = [];
  let selectCalls = 0;
  try {
    const translator = makeTranslator(req.code);
    result.targetMatches = !translator.webRegexp?.root || translator.webRegexp.root.test(req.url);
    const translate = new Zotero.Translate.Web();
    translate.setDocument(parseDocument(req.html, req.url));
    translate.setTranslatorProvider(provider);
    translate.setTranslator(translator);
    translate.setHandler('debug', (_: unknown, message: unknown) => {
      log.push(typeof message == 'string' ? message : Zotero.Utilities.varDump(message));
      return false;
    });
    translate.setHandler('error', (_: unknown, error: unknown) => {
      result.error ??= errorText(error);
    });
    translate.setHandler('select', (_: unknown, items: Record<string, string>, callback: (i: unknown) => void) => {
      selectCalls++;
      result.selectItems = items;
      // Tests translate the first three results, like Zotero's tester; the preview only lists them
      const chosen = req.expected ? Object.fromEntries(Object.entries(items).slice(0, 3)) : false;
      setTimeout(() => callback(chosen));
      return chosen;
    });
    const found = await translate.getTranslators(false, true);
    if (found.length) {
      result.detected = found[0].itemType;
      raw = (await translate.translate()) ?? [];
      result.items = raw.length ? new Test({ type: 'web', url: req.url, items: raw }).items : [];
    }
  } catch (e) {
    result.error ??= errorText(e);
  }
  if (req.expected) result.test = compare(req.expected, result, raw, selectCalls);
  return result;
}

/** TranslatorTester#_translateWeb and #runTest from zotero/translate. */
function compare(expected: TestCase, result: EngineResult, raw: any[], selectCalls: number): TestOutcome {
  let test: any;
  try {
    test = new Test(expected);
  } catch (e) {
    return { status: 'failure', reason: errorText(e) };
  }
  let items: any[] | 'multiple' | null = raw;
  let reason: string | undefined;
  if (!result.detected) {
    items = null;
    reason = 'Detection failed';
  } else if (!raw.length) {
    items = null;
    reason = result.error ?? 'Translator did not return any items';
  } else if (selectCalls > 1) {
    items = null;
    reason = 'Translator called selectItems multiple times';
  } else if (selectCalls) {
    items = 'multiple';
  }

  if (!items) {
    if (!result.detected && test.detectedItemType === false) return { status: 'success' };
    return { status: 'failure', reason };
  }

  const updatedTest = new Test(test);
  updatedTest.detectedItemType = result.detected;
  updatedTest.items = items;
  const updated = JSON.parse(JSON.stringify(updatedTest)) as TestCase;

  if (test.detectedItemType !== result.detected) {
    return { status: 'failure', reason: 'Detection returned wrong item type', updated, diff: test.diffWith(updatedTest) };
  }
  if ((test.items === 'multiple' || items === 'multiple') && test.items !== items) {
    return {
      status: 'failure',
      reason: `Expected ${test.items === 'multiple' ? 'multiple' : 'single item'}, got ${items === 'multiple' ? 'multiple' : 'single item'}`,
      updated,
    };
  }
  if (!test.equals(updatedTest)) {
    return { status: 'failure', reason: 'Data mismatch', updated, diff: test.diffWith(updatedTest) };
  }
  return { status: 'success', updated };
}

// --- the parts of zotero/translate a consumer implements ----------------------------

function install() {
  Zotero.HTTP.UnexpectedStatusException = Zotero.HTTP.StatusError;

  Zotero.HTTP.request = async function (method: string, url: string, options: any = {}) {
    options = { body: null, headers: {}, responseType: '', responseCharset: null, successCodes: null, ...options };
    let body: string | null = null;
    const headers: Record<string, string> = { ...options.headers };
    if (options.body != null) {
      if (['GET', 'HEAD'].includes(method)) throw new Error(`HTTP ${method} cannot have a request body (${options.body})`);
      body = typeof options.body == 'string' ? options.body : JSON.stringify(options.body);
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    Zotero.debug(`HTTP ${method} ${url}`);
    const res = await ask<HttpResponse>({ type: 'http', reqId: nextReqId++, method, url, headers, body });
    const contentType = res.headers['content-type'] ?? '';
    const text = res.body ? decode(res.body, contentType, options.responseCharset) : '';
    let response: unknown = text;
    switch (options.responseType) {
      case 'document':
        response = parseDocument(text, res.url, contentType || 'text/html');
        break;
      case 'json':
        try {
          response = JSON.parse(text);
        } catch {
          response = null;
        }
        break;
      case 'arraybuffer':
        response = res.body;
        break;
      case 'blob':
        response = new Blob(res.body ? [res.body] : [], { type: contentType });
        break;
    }
    const xmlhttp = {
      status: res.status,
      statusText: '',
      responseURL: res.url,
      responseText: text,
      responseType: options.responseType,
      response,
      getAllResponseHeaders: () => Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n'),
      getResponseHeader: (name: string) => res.headers[name.toLowerCase()] ?? null,
    };
    const failed =
      res.error ||
      (options.successCodes === null && (res.status < 200 || res.status >= 300)) ||
      (Array.isArray(options.successCodes) && !options.successCodes.includes(res.status));
    if (failed && options.successCodes !== false) {
      const e = new Zotero.HTTP.StatusError(xmlhttp, url);
      e.xmlhttp = xmlhttp;
      if (res.error) e.message += ` (${res.error})`;
      throw e;
    }
    return xmlhttp;
  };

  Zotero.HTTP.wrapDocument = wrapDocument;

  Zotero.HTTP.processDocuments = async function (urls: string | string[], processor: (doc: Document, url: string) => unknown) {
    const list = typeof urls == 'string' ? [urls] : urls;
    const results = [];
    for (const url of list) {
      const xmlhttp = await Zotero.HTTP.request('GET', url, { responseType: 'document' });
      results.push(await processor(xmlhttp.response, xmlhttp.responseURL));
    }
    return results;
  };

  Zotero.Translate.ItemSaver.prototype.saveItems = async function (items: any[]) {
    // Copies: translate.js removes attachments from the originals afterwards, since no
    // attachment is downloaded here
    return items.map((item) => ({ ...item, attachments: item.attachments.map((a: object) => ({ ...a })) }));
  };

  Zotero.Debug.init(true);
  Zotero.Debug.log = (message: unknown, level = 3) => {
    // Engine messages are verbose; keep errors and warnings
    if (level <= 2) log.push(typeof message == 'string' ? message : Zotero.Utilities.varDump(message));
  };
}

// --- start-up -------------------------------------------------------------------------

async function start() {
  try {
    // Translator code is evaluated with eval(); browsers that forbid it here (Firefox
    // has no sandbox pages for extensions) get the approximate preview instead
    new Function('return 1')();
    install();
    Zotero.Schema.init(ZOTERO_SCHEMA);
    Zotero.Date.init(ZOTERO_DATE_FORMATS);
    // @ts-ignore -- Zotero's JavaScript module, copied by scripts/update-engine.mjs
    ({ Test } = await import('@/vendor/zotero/test.mjs'));
  } catch (e) {
    post({ type: 'ready', available: false, error: errorText(e) });
    return;
  }

  // Runs one at a time: the log and translator cache are shared. A translator that
  // never finishes must not block the next run.
  let queue = Promise.resolve();
  window.addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const msg = event.data as PanelToEngine;
    if (msg.type === 'run') {
      queue = queue.then(async () => {
        const timeout = new Promise<EngineResult>((resolve) =>
          setTimeout(() => resolve({ targetMatches: false, detected: false, items: [], log, error: 'Timed out' }), RUN_TIMEOUT),
        );
        post({ type: 'result', id: msg.id, result: await Promise.race([run(msg), timeout]) });
      });
    } else if (msg.type === 'httpResult' || msg.type === 'translatorResult') {
      pending.get(msg.reqId)?.(msg);
      pending.delete(msg.reqId);
    }
  });
  post({ type: 'ready', available: true, versions: ZOTERO_VERSIONS });
}

export default defineUnlistedScript({ exclude: ['firefox'], main: start });
