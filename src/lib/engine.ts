// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// The side panel's side of the engine page (public/engine.html, engine-main.ts):
// starts it in a hidden frame, sends it translators to run, and does the network
// requests it cannot do itself from its sandbox.

import type { EngineResult, EngineToPanel, HttpRequest, PanelToEngine, Ready, RunRequest } from './engineProtocol';
import { zoteroTranslatorCode } from './sources';

const START_TIMEOUT = 10000;
const RUN_TIMEOUT = 60000;
const REPO_CODE = 'https://www.zotero.org/repo/code/';

export type RunInput = Omit<RunRequest, 'type' | 'id'>;

export class Engine {
  private frame: HTMLIFrameElement;
  private nextId = 1;
  private waiting = new Map<number, (r: EngineResult) => void>();
  /** Resolves when the engine has started; `available` is false where it cannot run (Firefox). */
  readonly ready: Promise<Ready>;

  constructor(url = browser.runtime.getURL('/engine.html')) {
    this.frame = Object.assign(document.createElement('iframe'), { src: url, hidden: true, title: 'Zotero' });
    let started: (r: Ready) => void;
    this.ready = new Promise<Ready>((resolve) => (started = resolve));
    // Firefox has no sandbox pages, where translator code may be evaluated; the engine is not in that build
    if (import.meta.env.FIREFOX) {
      started!({ type: 'ready', available: false, error: 'Not available in Firefox' });
      return;
    }
    setTimeout(() => started({ type: 'ready', available: false, error: 'The engine did not start' }), START_TIMEOUT);
    window.addEventListener('message', (event) => {
      if (event.source !== this.frame.contentWindow) return;
      const msg = event.data as EngineToPanel;
      switch (msg.type) {
        case 'ready':
          started(msg);
          break;
        case 'result':
          this.waiting.get(msg.id)?.(msg.result);
          this.waiting.delete(msg.id);
          break;
        case 'http':
          this.http(msg);
          break;
        case 'getTranslator':
          translatorCode(msg.translatorID).then((code) => this.send({ type: 'translatorResult', reqId: msg.reqId, code }));
          break;
      }
    });
    document.body.appendChild(this.frame);
  }

  private send(msg: PanelToEngine, transfer: Transferable[] = []) {
    this.frame.contentWindow?.postMessage(msg, '*', transfer);
  }

  async run(input: RunInput, timeoutMs = RUN_TIMEOUT): Promise<EngineResult> {
    const ready = await this.ready;
    if (!ready.available) throw new Error(ready.error ?? 'The engine is not available');
    const id = this.nextId++;
    return new Promise<EngineResult>((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve({ targetMatches: false, detected: false, items: [], log: [], error: 'Timed out' });
      }, timeoutMs);
      this.waiting.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.send({ type: 'run', id, ...input });
    });
  }

  private async http(req: HttpRequest) {
    try {
      const res = await fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.body,
        credentials: 'include',
        signal: AbortSignal.timeout(30000),
      });
      const body = await res.arrayBuffer();
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => (headers[k] = v));
      this.send({ type: 'httpResult', reqId: req.reqId, status: res.status, url: res.url || req.url, headers, body }, [body]);
    } catch (e) {
      this.send({ type: 'httpResult', reqId: req.reqId, status: 0, url: req.url, headers: {}, body: null, error: String((e as Error).message ?? e) });
    }
  }
}

/** Code for a translator another translator loads: from Zotero on this computer, else from zotero.org. */
async function translatorCode(translatorID: string): Promise<string | null> {
  try {
    const code = await zoteroTranslatorCode({ translatorID, label: translatorID, translatorType: 0 }, false);
    if (code) return code;
  } catch {
    /* Zotero is not running */
  }
  try {
    const res = await fetch(REPO_CODE + encodeURIComponent(translatorID), { signal: AbortSignal.timeout(15000) });
    if (res.ok) return await res.text();
  } catch {
    /* offline */
  }
  return null;
}

/** A page's HTML as a static HTTP request sees it, like Zotero's translator tester loads test pages. */
export async function fetchPage(url: string): Promise<{ html: string; url: string }> {
  const res = await fetch(url, { credentials: 'include', signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.arrayBuffer();
  const type = res.headers.get('content-type') ?? '';
  let charset = /charset=["']?([^;"'\s]+)/i.exec(type)?.[1];
  if (!charset) charset = /<meta[^>]+charset=["']?([^"'\s/>;]+)/i.exec(new TextDecoder('latin1').decode(body.slice(0, 2048)))?.[1];
  let html: string;
  try {
    html = new TextDecoder(charset || 'utf-8').decode(body);
  } catch {
    html = new TextDecoder().decode(body);
  }
  return { html, url: res.url || url };
}

let shared: Engine | null = null;

/** One engine per panel. */
export function engine(): Engine {
  return (shared ??= new Engine());
}
