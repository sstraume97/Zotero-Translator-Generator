// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Questions to Claude Code about hand-written code, sent through the local bridge
// (public/claude-bridge.mjs). Claude answers with text and, for changes, edit blocks;
// the panel shows them as a diff, and nothing changes until the user accepts it.

export const BRIDGE_PORT = 23120;
const PROTOCOL = 1;

export type ClaudeAction = 'explain' | 'analyse' | 'fix' | 'simplify' | 'question';
/** Actions that ask for changes to the code. */
export const EDITING: ClaudeAction[] = ['fix', 'simplify'];
export const MODELS = ['', 'haiku', 'sonnet', 'opus'] as const;

export interface BridgeSettings {
  token: string;
  port: number;
  model: (typeof MODELS)[number];
  /** Send the page's HTML along with the code */
  sendPage: boolean;
}

export const defaultBridge = (): BridgeSettings => ({ token: '', port: BRIDGE_PORT, model: '', sendPage: false });

export interface ClaudeRequest {
  action: ClaudeAction;
  /** Language of the answer */
  language: 'nb' | 'en';
  code: string;
  label: string;
  target: string;
  /** What the user typed */
  instruction?: string;
  /** A part of the code the question is about */
  selection?: { line: number; text: string };
  /** What the panel could not turn into settings, as readable lines */
  notUnderstood?: string[];
  url?: string;
  /** What running the translator on the page gave, or failed with */
  result?: string;
  /** Results of failed tests */
  tests?: string[];
  html?: string;
  history?: { question: string; answer: string }[];
}

const TASKS: Record<ClaudeAction, string> = {
  explain: 'Explain what the code does, so that someone who can read a little JavaScript understands it. Start with one or two sentences on the whole, then go through the parts that matter. Do not propose changes.',
  analyse: 'Analyse the hand-written logic. Explain what the parts listed as not understood by the panel do and why they are there, and point out real errors or fragile spots (selectors, language, missing values, page types that are not handled), the most important first. Say when something looks fine. Do not include edit blocks.',
  fix: 'Find the cause of the problem and fix it with the smallest change that works. If the information you have shows no problem, say so and make no change.',
  simplify: 'Rewrite the parts the panel does not understand so that they use the patterns it understands, without changing what the translator saves. Leave a part alone when that is not possible, and say why.',
  question: 'Answer the question. If it asks for a change to the code, include edit blocks.',
};

const PATTERNS = `The panel recognises these patterns and can show and edit them as settings:
- \`item.field = text(doc, 'sel')\`, \`attr(doc, 'sel', 'attribute')\`, a fixed string, \`url\`, alternatives with \`||\`, and ZU.trimInternal, ZU.strToISO, ZU.cleanDOI/ISBN/ISSN, ZU.capitalizeTitle, \`.replace(/re/g, '…')\`, \`(x.match(/re/) || [])[1]\`, \`.slice(0, 10)\`, template literals of such values
- helper functions that only compute and return a value from \`doc\`
- \`for (let el of doc.querySelectorAll('sel')) item.creators.push(ZU.cleanAuthor(el.textContent, 'author'))\`, optionally over \`value.split(/re/)\`, and the same with item.tags
- \`item.attachments.push({ url, title: '…', mimeType: '…' })\` with a link found by a selector
- detectWeb with \`if (url.includes('…')) return 'itemType';\` or \`doc.querySelector('…')\`, and getSearchResults(doc, checkOnly) with one querySelectorAll`;

const FACTS = `Facts about Zotero web translators:
- detectWeb(doc, url) returns an item type, 'multiple' or false and must be quick and synchronous. doWeb(doc, url) saves items with new Zotero.Item(type) … item.complete().
- Available: ZU (Zotero.Utilities), text(), attr(), innerText(), requestText/requestJSON/requestDocument (async), Zotero.selectItems, Zotero.loadTranslator. No DOM changes, no window or fetch.
- Field names must be valid for the item type in Zotero's schema.
- Translators in zotero/translators indent with tabs.`;

const EDIT_FORMAT = `Give every change to the code as an edit block, in exactly this form and outside any other markdown:

<<<<<<< SEARCH
lines copied exactly from the code, with the same indentation, enough of them to be unique
=======
the new lines
>>>>>>> REPLACE

Use several small blocks rather than one large one. Before the blocks, say in a few sentences what you changed and why.`;

/** Closing tags in the data could end it early and pass the rest off as instructions. */
const data = (tag: string, text: string) => `<${tag}>\n${text.replace(/<(\/?)(page|result|code)>/gi, '<$1$2 >')}\n</${tag}>`;

export function buildPrompt(r: ClaudeRequest): string {
  const parts = [
    `# Task\n${TASKS[r.action]}`,
    `Answer in ${r.language === 'nb' ? 'Norwegian (bokmål)' : 'English'}. Be brief and concrete. The answer is shown in a narrow side panel: no tables, and no headings unless the answer is long.`,
  ];
  if (r.instruction?.trim()) parts.push(`# What the user writes\n${r.instruction.trim()}`);
  if (r.action !== 'explain') parts.push(`# Background\n${FACTS}\n\n${PATTERNS}`);
  if (EDITING.includes(r.action) || r.action === 'question') parts.push(`# Changes\n${EDIT_FORMAT}`);
  if (r.history?.length) {
    parts.push(`# Earlier in this conversation\n${r.history.map((h) => `The user: ${h.question}\n\nYou: ${h.answer}`).join('\n\n')}`);
  }
  parts.push(`# The translator\nName: ${JSON.stringify(r.label)}\nTarget (regular expression for the addresses it handles): ${JSON.stringify(r.target)}\nThe JSON header and the test cases are kept elsewhere and are not part of the code.\n\n${data('code', r.code)}`);
  if (r.selection) parts.push(`# The part this is about (from line ${r.selection.line})\n${data('code', r.selection.text)}`);
  if (r.notUnderstood?.length) parts.push(`# Not understood by the panel\n${r.notUnderstood.map((x) => `- ${x}`).join('\n')}`);
  if (r.url) parts.push(`# The open page\n${JSON.stringify(r.url)}`);
  if (r.result) parts.push(`# Result of running the translator on the page\n${data('result', r.result)}`);
  if (r.tests?.length) parts.push(`# Failed tests (- expected, + actual)\n${r.tests.map((x) => data('result', x)).join('\n')}`);
  if (r.html) parts.push(`# HTML of the page (shortened)\n${data('page', r.html)}`);
  return parts.join('\n\n');
}

export const HTML_LIMIT = 120_000;

/** The page without what translators rarely read: styles, scripts (except JSON-LD), graphics and form values. */
export function pageForClaude(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of doc.querySelectorAll('style, svg, noscript, iframe, template, link[rel="stylesheet"], link[rel="preload"], script:not([type="application/ld+json"])')) el.remove();
  for (const el of doc.querySelectorAll('input, textarea')) {
    el.removeAttribute('value');
    if (el.tagName === 'TEXTAREA') el.textContent = '';
  }
  for (const el of doc.querySelectorAll('*')) {
    for (const a of [...el.attributes]) {
      if (a.name === 'style' || a.name.startsWith('on') || a.value.startsWith('data:')) el.removeAttribute(a.name);
    }
  }
  const out = doc.documentElement.outerHTML.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');
  return out.length > HTML_LIMIT ? `${out.slice(0, HTML_LIMIT)}\n… (cut)` : out;
}

export interface Edit {
  search: string;
  replace: string;
}

const EDIT_RE = /^[ \t]*<{5,} SEARCH[ \t]*\r?\n([\s\S]*?)^[ \t]*={5,}[ \t]*\r?\n([\s\S]*?)^[ \t]*>{5,} REPLACE[ \t]*$/gm;

/** Splits an answer into its text and its edit blocks. An unfinished block (while streaming) is left out. */
export function parseAnswer(answer: string): { text: string; edits: Edit[] } {
  const edits: Edit[] = [];
  let text = answer.replace(EDIT_RE, (_, search: string, replace: string) => {
    edits.push({ search: search.replace(/\r?\n$/, ''), replace: replace.replace(/\r?\n$/, '') });
    return '';
  });
  const open = text.search(/^[ \t]*<{5,}( |$)/m);
  if (open !== -1) text = text.slice(0, open);
  // Fences left empty when a block was wrapped in one
  text = text.replace(/^```\w*\s*```$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return { text, edits };
}

/** Applies edit blocks. A block must match exactly one place (spaces at line ends don't count). */
export function applyEdits(code: string, edits: Edit[]): { code: string; failed: Edit[] } {
  const failed: Edit[] = [];
  const crlf = code.includes('\r\n');
  let out = code.replace(/\r\n/g, '\n');
  for (const e of edits) {
    const search = e.search.replace(/\r\n/g, '\n');
    const replace = e.replace.replace(/\r\n/g, '\n');
    const at = findOnce(out, search);
    if (at) out = out.slice(0, at[0]) + replace + out.slice(at[1]);
    else failed.push(e);
  }
  return { code: crlf ? out.replace(/\n/g, '\r\n') : out, failed };
}

function findOnce(code: string, search: string): [number, number] | null {
  if (!search.trim()) return null;
  const first = code.indexOf(search);
  if (first !== -1) return code.indexOf(search, first + 1) === -1 ? [first, first + search.length] : null;
  const pattern = search.split('\n').map((l) => l.trimEnd().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[ \\t]*\\n');
  const found = [...code.matchAll(new RegExp(`^${pattern}[ \\t]*$`, 'gm'))];
  return found.length === 1 ? [found[0].index, found[0].index + found[0][0].length] : null;
}

/** Web addresses' hosts that a change adds, to point out before it is accepted. */
export function addedHosts(before: string, after: string): string[] {
  const hosts = (s: string) => new Set([...s.matchAll(/\b(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)].map((m) => m[1].toLowerCase()));
  const old = hosts(before);
  return [...hosts(after)].filter((h) => !old.has(h));
}

// --- the bridge ---------------------------------------------------------------------

export type BridgeError = 'offline' | 'token' | 'busy' | 'tooLarge' | 'version' | 'notFound' | 'timeout' | 'claude';

export class BridgeFailure extends Error {
  constructor(readonly code: BridgeError, detail = '') {
    super(detail);
  }
}

async function call(s: BridgeSettings, path: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`http://127.0.0.1:${s.port}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${s.token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new BridgeFailure('offline');
  }
  if (res.ok) return res;
  const code = ({ 401: 'token', 413: 'tooLarge', 429: 'busy' } as Record<number, BridgeError>)[res.status] ?? 'claude';
  throw new BridgeFailure(code, `HTTP ${res.status}`);
}

/** Checks the connection. Returns Claude Code's version. */
export async function bridgeStatus(s: BridgeSettings): Promise<string> {
  const res = await call(s, '/status', { signal: AbortSignal.timeout(15_000) });
  const body = await res.json().catch(() => ({}));
  if (body.protocol !== PROTOCOL) throw new BridgeFailure('version');
  if (!body.claude) throw new BridgeFailure('notFound');
  return body.claude;
}

/** Asks, calling `onText` with the answer so far. Returns the whole answer. */
export async function askClaude(s: BridgeSettings, prompt: string, onText: (answer: string) => void, signal: AbortSignal): Promise<string> {
  const res = await call(s, '/ask', { method: 'POST', body: JSON.stringify({ prompt, model: s.model }), signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let answer = '';
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines) {
      const m = JSON.parse(line);
      if (m.type === 'text') onText((answer += m.text));
      else if (m.type === 'error') throw new BridgeFailure(m.code, m.message);
      else if (m.type === 'done') return answer;
    }
  }
  throw new BridgeFailure('offline');
}
