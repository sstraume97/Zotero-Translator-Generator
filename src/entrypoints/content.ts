// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Content script: element picker, selector highlighting and live evaluation
// of the translator spec against the current page.

import { evaluate } from '@/lib/evaluate';
import type { ContentToPanel, PageHtml, PageInfo, PanelToContent, PickMode } from '@/lib/messages';
import { candidates, jsonLdPaths, looksLikeEMSource, metaTags } from '@/lib/selector';

const VALUE_ATTRIBUTES = ['href', 'src', 'content', 'datetime', 'title', 'alt', 'value', 'data-doi', 'data-date', 'aria-label'];

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    // The script can be injected twice (declared + scripting fallback)
    if ((window as any).__ztgLoaded) return;
    (window as any).__ztgLoaded = true;

    const picker = new Picker();
    const highlighter = new Highlighter();

    browser.runtime.onMessage.addListener((msg: PanelToContent, _sender, sendResponse) => {
      switch (msg.type) {
        case 'ping':
          sendResponse('pong');
          return;
        case 'pick':
          picker.start(msg.requestId, msg.mode);
          sendResponse(true);
          return;
        case 'cancelPick':
          picker.stop(true);
          sendResponse(true);
          return;
        case 'highlight':
          highlighter.show(msg.selector);
          sendResponse(true);
          return;
        case 'evaluate':
          try {
            sendResponse(evaluate(msg.spec, document, location.href));
          } catch (e) {
            sendResponse({ error: String((e as Error).message ?? e) });
          }
          return;
        case 'pageHtml': {
          // Without the picker's overlay
          const root = document.documentElement.cloneNode(true) as HTMLElement;
          root.querySelector('#ztg-overlay-host')?.remove();
          const doctype = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : '';
          const page: PageHtml = { url: location.href, html: doctype + root.outerHTML };
          sendResponse(page);
          return;
        }
        case 'pageInfo': {
          const meta = metaTags(document);
          const info: PageInfo = {
            url: location.href,
            title: document.title,
            meta,
            emFriendly: looksLikeEMSource(meta),
            jsonLd: !!document.querySelector('script[type="application/ld+json"]'),
            jsonLdPaths: jsonLdPaths(document),
          };
          sendResponse(info);
          return;
        }
      }
    });
  },
});

function send(msg: ContentToPanel) {
  browser.runtime.sendMessage(msg).catch(() => {
    /* panel closed */
  });
}

/** An overlay host in a shadow root so page styles can't interfere. */
function overlayRoot(): ShadowRoot {
  let host = document.getElementById('ztg-overlay-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'ztg-overlay-host';
    host.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;';
    document.documentElement.appendChild(host);
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      .box { position: fixed; pointer-events: none; box-sizing: border-box; border-radius: 2px; }
      .hover { border: 2px solid #cc2936; background: rgba(204, 41, 54, .12); }
      .similar { border: 1px dashed #cc2936; background: rgba(204, 41, 54, .06); }
      .match { border: 2px solid #2e7dd7; background: rgba(46, 125, 215, .12); }
      .label, .hint { position: fixed; font: 12px/1.4 system-ui, sans-serif; color: #fff; background: #1f1f1f;
        padding: 2px 6px; border-radius: 3px; white-space: nowrap; max-width: 60vw; overflow: hidden; text-overflow: ellipsis; }
      .hint { left: 50%; bottom: 16px; transform: translateX(-50%); padding: 6px 10px; background: #cc2936; }
    `;
    root.appendChild(style);
  }
  return host.shadowRoot!;
}

function placeBox(box: HTMLElement, rect: DOMRect) {
  box.style.left = `${rect.left}px`;
  box.style.top = `${rect.top}px`;
  box.style.width = `${rect.width}px`;
  box.style.height = `${rect.height}px`;
}

function isOverlay(el: Element | null): boolean {
  return !!el && (el.id === 'ztg-overlay-host' || !!el.closest?.('#ztg-overlay-host'));
}

class Highlighter {
  private boxes: HTMLElement[] = [];
  private selector = '';
  private onScroll = () => this.render();

  show(selector: string) {
    this.selector = selector;
    this.render();
    if (selector) window.addEventListener('scroll', this.onScroll, true);
    else window.removeEventListener('scroll', this.onScroll, true);
  }

  private render() {
    this.boxes.forEach((b) => b.remove());
    this.boxes = [];
    if (!this.selector) return;
    let els: Element[] = [];
    try {
      els = [...document.querySelectorAll(this.selector)].slice(0, 200);
    } catch {
      return;
    }
    const root = overlayRoot();
    els.forEach((el, i) => {
      const box = document.createElement('div');
      box.className = 'box match';
      placeBox(box, el.getBoundingClientRect());
      root.appendChild(box);
      this.boxes.push(box);
      if (i === 0) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
}

class Picker {
  private requestId = '';
  private mode: PickMode = 'single';
  private current: Element | null = null;
  private box: HTMLElement | null = null;
  private label: HTMLElement | null = null;
  private hint: HTMLElement | null = null;
  private similarBoxes: HTMLElement[] = [];

  start(requestId: string, mode: PickMode) {
    this.stop(false);
    this.requestId = requestId;
    this.mode = mode;
    const root = overlayRoot();
    this.box = Object.assign(document.createElement('div'), { className: 'box hover' });
    this.label = Object.assign(document.createElement('div'), { className: 'label' });
    this.hint = Object.assign(document.createElement('div'), {
      className: 'hint',
      textContent: browser.i18n.getUILanguage().startsWith('n')
        ? 'Klikk for å velge · ↑/↓ forelder/barn · Esc avbryter'
        : 'Click to pick · ↑/↓ parent/child · Esc cancels',
    });
    root.append(this.box, this.label, this.hint);
    document.addEventListener('mouseover', this.onOver, true);
    document.addEventListener('click', this.onClick, true);
    document.addEventListener('mousedown', this.swallow, true);
    document.addEventListener('mouseup', this.swallow, true);
    document.addEventListener('keydown', this.onKey, true);
  }

  stop(notify: boolean) {
    if (!this.requestId) return;
    document.removeEventListener('mouseover', this.onOver, true);
    document.removeEventListener('click', this.onClick, true);
    document.removeEventListener('mousedown', this.swallow, true);
    document.removeEventListener('mouseup', this.swallow, true);
    document.removeEventListener('keydown', this.onKey, true);
    [this.box, this.label, this.hint, ...this.similarBoxes].forEach((e) => e?.remove());
    this.similarBoxes = [];
    this.box = this.label = this.hint = null;
    if (notify) send({ type: 'pickCancelled', requestId: this.requestId });
    this.requestId = '';
    this.current = null;
  }

  private swallow = (e: Event) => {
    if (isOverlay(e.target as Element)) return;
    e.preventDefault();
    e.stopPropagation();
  };

  private onOver = (e: MouseEvent) => {
    const el = e.target as Element;
    if (isOverlay(el)) return;
    this.setCurrent(el);
  };

  private setCurrent(el: Element) {
    this.current = el;
    const rect = el.getBoundingClientRect();
    placeBox(this.box!, rect);
    const cls = [...el.classList].slice(0, 3).map((c) => `.${c}`).join('');
    this.label!.textContent = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls}`;
    this.label!.style.left = `${Math.max(0, rect.left)}px`;
    this.label!.style.top = `${rect.top > 24 ? rect.top - 22 : rect.bottom + 2}px`;
    this.showSimilar(el);
  }

  /** In `similar` mode, preview which other elements the generalised selector matches. */
  private showSimilar(el: Element) {
    this.similarBoxes.forEach((b) => b.remove());
    this.similarBoxes = [];
    if (this.mode !== 'similar') return;
    const similar = candidates(el).find((c) => c.kind === 'similar');
    if (!similar) return;
    const root = overlayRoot();
    for (const other of [...document.querySelectorAll(similar.selector)].slice(0, 100)) {
      if (other === el) continue;
      const b = Object.assign(document.createElement('div'), { className: 'box similar' });
      placeBox(b, other.getBoundingClientRect());
      root.appendChild(b);
      this.similarBoxes.push(b);
    }
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.stop(true);
    } else if (e.key === 'ArrowUp' && this.current?.parentElement && this.current.parentElement !== document.documentElement) {
      e.preventDefault();
      this.setCurrent(this.current.parentElement);
    } else if (e.key === 'ArrowDown' && this.current?.firstElementChild) {
      e.preventDefault();
      this.setCurrent(this.current.firstElementChild);
    } else if (e.key === 'Enter' && this.current) {
      e.preventDefault();
      this.pick(this.current);
    }
  };

  private onClick = (e: MouseEvent) => {
    if (isOverlay(e.target as Element)) return;
    e.preventDefault();
    e.stopPropagation();
    this.pick(this.current ?? (e.target as Element));
  };

  private pick(el: Element) {
    const requestId = this.requestId;
    let cands = candidates(el);
    // Put the kind the caller asked for first
    if (this.mode === 'similar') cands = [...cands].sort((a, b) => (a.kind === 'similar' ? -1 : b.kind === 'similar' ? 1 : 0));
    const attributes = VALUE_ATTRIBUTES.filter((a) => el.hasAttribute(a)).map((name) => ({
      name,
      value: name === 'href' || name === 'src' ? ((el as any)[name] ?? el.getAttribute(name)) : el.getAttribute(name)!,
    }));
    this.stop(false);
    send({
      type: 'picked',
      requestId,
      candidates: cands,
      attributes,
      text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
      tag: el.tagName.toLowerCase(),
    });
  }
}
