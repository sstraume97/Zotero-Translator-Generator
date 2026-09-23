// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Messages between the side panel and the engine page, which runs translators with
// Zotero's own translation architecture (zotero/translate). The engine page is
// sandboxed: it can run translator code, but has no extension APIs and cannot make
// cross-origin requests, so the panel does network requests for it.

import type { TestCase } from './generator';

export interface RunRequest {
  type: 'run';
  id: number;
  /** The complete translator file (JSON header + code) */
  code: string;
  url: string;
  html: string;
  /** Compare with this test case, the way Zotero's translator tester does */
  expected?: TestCase;
}

export interface HttpResponse {
  type: 'httpResult';
  reqId: number;
  status: number;
  url: string;
  headers: Record<string, string>;
  body: ArrayBuffer | null;
  error?: string;
}

export interface TranslatorResponse {
  type: 'translatorResult';
  reqId: number;
  code: string | null;
}

export type PanelToEngine = RunRequest | HttpResponse | TranslatorResponse;

export interface HttpRequest {
  type: 'http';
  reqId: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
}

export interface TranslatorRequest {
  type: 'getTranslator';
  reqId: number;
  translatorID: string;
}

export interface TestOutcome {
  status: 'success' | 'failure';
  reason?: string;
  /** Line diff between the expected and the actual test, as Zotero shows it */
  diff?: string;
  /** The test updated with the actual result */
  updated?: TestCase;
}

export interface EngineResult {
  /** The translator's `target` matches the URL (Zotero only offers it then) */
  targetMatches: boolean;
  /** What detectWeb returned: an item type, 'multiple' or false */
  detected: string | false;
  /** Saved items, cleaned like Zotero's translator tester does (the shape of test cases) */
  items: Record<string, unknown>[];
  /** Results offered by Zotero.selectItems() on a list page */
  selectItems?: Record<string, string>;
  error?: string;
  /** Zotero's debug output, including Zotero.debug() from the translator */
  log: string[];
  test?: TestOutcome;
}

export interface Ready {
  type: 'ready';
  /** false when the browser does not allow the engine to run code (Firefox) */
  available: boolean;
  error?: string;
  versions?: Record<string, unknown>;
}

export type EngineToPanel =
  | Ready
  | { type: 'result'; id: number; result: EngineResult }
  | HttpRequest
  | TranslatorRequest;
