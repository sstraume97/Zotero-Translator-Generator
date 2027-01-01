// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Talking to the content script in the active tab.

import { t } from '@/lib/i18n';
import type { ContentToPanel, EvaluateResponse, PageHtml, PageInfo, PanelToContent, PickMode, PickedElement } from '@/lib/messages';
import type { TranslatorSpec } from '@/lib/model';

const isOwnPage = (url?: string) => !!url?.startsWith(browser.runtime.getURL('/'));

/**
 * The web page the panel works on: the active tab of the panel's window, or, when
 * the panel is opened as a normal page, the most recently used active web tab.
 */
export async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab && !isOwnPage(tab.url)) return tab;
  const tabs = await browser.tabs.query({ active: true, windowType: 'normal' });
  return tabs.filter((t) => !isOwnPage(t.url)).sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
}

async function sendTo<T>(tabId: number, msg: PanelToContent): Promise<T> {
  return (await browser.tabs.sendMessage(tabId, msg)) as T;
}

/** Makes sure the content script runs in the tab; injects it if needed. */
export async function ensureContent(tabId: number): Promise<boolean> {
  try {
    if ((await sendTo(tabId, { type: 'ping' })) === 'pong') return true;
  } catch {
    /* not injected yet */
  }
  try {
    await browser.scripting.executeScript({ target: { tabId }, files: ['/content-scripts/content.js'] });
    return (await sendTo(tabId, { type: 'ping' })) === 'pong';
  } catch {
    return false;
  }
}

export async function pageInfo(tabId: number): Promise<PageInfo | null> {
  try {
    return await sendTo<PageInfo>(tabId, { type: 'pageInfo' });
  } catch {
    return null;
  }
}

export async function pageHtml(tabId: number): Promise<PageHtml | null> {
  try {
    return await sendTo<PageHtml>(tabId, { type: 'pageHtml' });
  } catch {
    return null;
  }
}

export async function evaluateSpec(tabId: number, spec: TranslatorSpec): Promise<EvaluateResponse | null> {
  try {
    return await sendTo<EvaluateResponse>(tabId, { type: 'evaluate', spec });
  } catch {
    return null;
  }
}

export function highlight(tabId: number | undefined, selector: string) {
  if (tabId === undefined) return;
  sendTo(tabId, { type: 'highlight', selector }).catch(() => {});
}

let pending: { requestId: string; resolve: (p: PickedElement | null) => void } | null = null;

browser.runtime.onMessage.addListener((msg: ContentToPanel) => {
  if (!pending || msg.requestId !== pending.requestId) return;
  const { resolve } = pending;
  pending = null;
  resolve(msg.type === 'picked' ? msg : null);
});

/** Starts the element picker; resolves with the picked element or null when cancelled. */
export function pick(tabId: number, mode: PickMode): Promise<PickedElement | null> {
  cancelPick(tabId);
  const requestId = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    pending = { requestId, resolve };
    sendTo(tabId, { type: 'pick', requestId, mode, hint: t.pickerHint }).catch(() => {
      pending = null;
      resolve(null);
    });
  });
}

export function cancelPick(tabId: number | undefined) {
  if (pending) {
    pending.resolve(null);
    pending = null;
  }
  if (tabId !== undefined) sendTo(tabId, { type: 'cancelPick' }).catch(() => {});
}

/**
 * Opens `url` in a background tab, waits until it has loaded plus `seconds` for
 * scripts, and returns the page as it is then (test cases with `defer`).
 */
export async function loadInTab(url: string, seconds: number): Promise<PageHtml> {
  const tab = await browser.tabs.create({ url, active: false });
  try {
    const deadline = Date.now() + 30000;
    while ((await browser.tabs.get(tab.id!)).status !== 'complete') {
      if (Date.now() > deadline) throw new Error('Timed out');
      await new Promise((r) => setTimeout(r, 250));
    }
    await new Promise((r) => setTimeout(r, seconds * 1000));
    if (!(await ensureContent(tab.id!))) throw new Error('No access to the page');
    const page = await pageHtml(tab.id!);
    if (!page) throw new Error('No access to the page');
    return page;
  } finally {
    browser.tabs.remove(tab.id!).catch(() => {});
  }
}
