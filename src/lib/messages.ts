// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Messages between the side panel and the content script.

import type { Evaluation } from './evaluate';
import type { TranslatorSpec } from './model';
import type { JsonLdValue, MetaTag, SelectorCandidate } from './selector';

/** `single` = one element (fields), `similar` = a set of elements (authors, tags, result links). */
export type PickMode = 'single' | 'similar';

export type PanelToContent =
  | { type: 'ping' }
  /** `hint` is the help text at the bottom of the page, in the panel's language. */
  | { type: 'pick'; requestId: string; mode: PickMode; hint: string }
  | { type: 'cancelPick' }
  | { type: 'highlight'; selector: string }
  | { type: 'evaluate'; spec: TranslatorSpec }
  | { type: 'pageInfo' }
  | { type: 'pageHtml' };

export interface PickedElement {
  type: 'picked';
  requestId: string;
  candidates: SelectorCandidate[];
  /** Attributes of the element that may hold a value (href, content, datetime ...). */
  attributes: { name: string; value: string }[];
  text: string;
  tag: string;
}

export type ContentToPanel = PickedElement | { type: 'pickCancelled'; requestId: string };

export interface PageInfo {
  url: string;
  title: string;
  meta: MetaTag[];
  emFriendly: boolean;
  jsonLd: boolean;
  /** Values in the page's JSON-LD, for the JSON-LD source. */
  jsonLdPaths: JsonLdValue[];
}

export type EvaluateResponse = Evaluation | { error: string };

/** The page as it is now (after scripts have run), for the engine. */
export interface PageHtml {
  url: string;
  html: string;
}
