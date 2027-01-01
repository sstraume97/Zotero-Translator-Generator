// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// ---------------------------------------------------------------------------
// The example on the front page

const demo = document.querySelector('.demo');
if (demo) {
  const keys = [...demo.querySelectorAll('[data-field]')].map((e) => e.dataset.field);
  const hint = demo.querySelector('.pick-hint');
  const reset = demo.querySelector('.reset');
  const picked = new Set(['title']);

  const show = (latest) => {
    for (const e of demo.querySelectorAll('[data-pick], [data-field], [data-code]')) {
      const key = e.dataset.pick ?? e.dataset.field ?? e.dataset.code;
      e.classList.toggle('picked', picked.has(key));
      e.classList.toggle('latest', key === latest);
      if (e.dataset.pick) e.setAttribute('aria-pressed', String(picked.has(key)));
    }
    hint.textContent = picked.size === keys.length ? demo.dataset.done : demo.dataset.hint;
    reset.hidden = picked.size < 2;
  };
  demo.classList.add('live');
  demo.addEventListener('click', (event) => {
    const key = event.target.closest('[data-pick]')?.dataset.pick;
    if (!key) return;
    if (picked.has(key)) picked.delete(key);
    else picked.add(key);
    show(picked.has(key) ? key : undefined);
  });
  // A click on one author selects them all, so all are marked together
  const hover = (key) => {
    for (const e of demo.querySelectorAll('[data-pick]')) e.classList.toggle('hover', e.dataset.pick === key);
  };
  for (const type of ['pointerover', 'focusin']) demo.addEventListener(type, (e) => hover(e.target.closest('[data-pick]')?.dataset.pick));
  for (const type of ['pointerleave', 'focusout']) demo.addEventListener(type, () => hover());
  reset.addEventListener('click', () => {
    picked.clear();
    show();
    demo.querySelector('[data-pick]').focus();
  });
  show();
}

// ---------------------------------------------------------------------------
// Which section is being read

const toc = document.querySelector('.toc');
if (toc) {
  const links = new Map([...toc.querySelectorAll('a')].map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const headings = [...links.keys()].map((id) => document.getElementById(id));
  let current;
  const mark = () => {
    const passed = headings.filter((h) => h.getBoundingClientRect().top < 120);
    const link = links.get((passed.at(-1) ?? headings[0])?.id);
    if (!link || link === current) return;
    current?.removeAttribute('aria-current');
    link.setAttribute('aria-current', 'true');
    current = link;
    const box = toc.getBoundingClientRect();
    const at = link.getBoundingClientRect();
    if (at.top < box.top || at.bottom > box.bottom) toc.scrollTop += at.top - box.top - box.height / 2;
  };
  let waiting = false;
  addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; mark(); });
  }, { passive: true });
  mark();
}

// ---------------------------------------------------------------------------
// Search

const dialog = document.querySelector('dialog.search');
const opener = document.querySelector('.search-open');
const input = dialog.querySelector('input');
const status = dialog.querySelector('[role=status]');
const list = dialog.querySelector('ul');
const { root, lang } = document.body.dataset;
const fold = (text) => text.toLocaleLowerCase(lang);
let index;

async function load() {
  try {
    const response = await fetch(`${root}search-${lang}.json`);
    if (!response.ok) throw new Error(String(response.status));
    index = (await response.json()).map((e) => ({ ...e, page: fold(e.p), head: fold(e.h), text: fold(e.x) }));
  } catch {
    status.textContent = dialog.dataset.failed;
  }
}

/** The part of the text around the first match, with the words marked. */
function excerpt(entry, words) {
  const at = Math.min(...words.map((w) => entry.text.indexOf(w)).filter((i) => i >= 0));
  const start = Number.isFinite(at) ? Math.max(0, entry.x.lastIndexOf(' ', Math.max(0, at - 50)) + 1) : 0;
  const end = entry.x.length > start + 180 ? entry.x.lastIndexOf(' ', start + 180) : entry.x.length;
  return `${start ? '… ' : ''}${entry.x.slice(start, end > start ? end : start + 180)}${end < entry.x.length ? ' …' : ''}`;
}

function marked(text, words) {
  const fragment = document.createDocumentFragment();
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  text.split(pattern).forEach((part, i) => {
    if (i % 2) fragment.append(Object.assign(document.createElement('mark'), { textContent: part }));
    else fragment.append(part);
  });
  return fragment;
}

function search() {
  list.replaceChildren();
  const words = fold(input.value).split(/\s+/).filter((w) => w.length > 1);
  if (!index) return;
  if (!words.length) { status.textContent = dialog.dataset.hint; return; }
  const score = (e) => {
    let sum = 0;
    for (const w of words) {
      const found = (e.head.includes(w) ? 12 : 0) + (e.page.includes(w) ? 4 : 0) + Math.min(e.text.split(w).length - 1, 5);
      if (!found) return 0;
      sum += found;
    }
    return sum;
  };
  const hits = index.map((e) => [score(e), e]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 20);
  status.textContent = hits.length ? '' : dialog.dataset.none;
  for (const [, e] of hits) {
    const link = Object.assign(document.createElement('a'), { href: root + e.u });
    const title = document.createElement('strong');
    title.append(marked(e.h || e.p, words));
    const text = document.createElement('span');
    text.append(marked(excerpt(e, words), words));
    link.append(title, e.h ? Object.assign(document.createElement('em'), { textContent: e.p }) : '', text);
    const item = document.createElement('li');
    item.append(link);
    list.append(item);
  }
}

async function open() {
  if (dialog.open) return;
  dialog.showModal();
  input.select();
  if (!index) { status.textContent = ''; await load(); }
  search();
}

opener.hidden = false;
opener.addEventListener('click', open);
input.addEventListener('input', search);
dialog.addEventListener('click', (e) => {
  if (e.target === dialog || e.target.closest('button') || e.target.closest('a')) dialog.close();
});
dialog.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && !(e.key === 'Enter' && e.target === input)) return;
  const links = [...list.querySelectorAll('a')];
  if (!links.length) return;
  e.preventDefault();
  if (e.key === 'Enter') { links[0].click(); return; }
  const at = links.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
  (links[at] ?? input).focus();
});
addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if ((e.key === '/' && !typing) || (e.key === 'k' && (e.ctrlKey || e.metaKey))) {
    e.preventDefault();
    open();
  }
});
