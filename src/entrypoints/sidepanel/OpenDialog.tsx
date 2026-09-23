// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Dialog for opening an existing translator: local file, local Zotero, or GitHub.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@/lib/i18n';
import {
  githubTranslatorCode,
  githubTranslatorFiles,
  zoteroAvailable,
  zoteroTranslatorCode,
  zoteroTranslators,
  type TranslatorInfo,
} from '@/lib/sources';

let githubCache: string[] | null = null;
let zoteroCache: TranslatorInfo[] | null = null;

export function OpenDialog(props: { tabUrl?: string; onOpen: (raw: string, source: string) => void; onClose: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(t.loadError(String((e as Error).message ?? e)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="dialog">
        <header>
          <strong>{t.openTitle}</strong>
          <button type="button" class="close" onClick={props.onClose}>×</button>
        </header>
        {error && <p class="bad">{error}</p>}
        {busy && <p class="hint">{t.loading}</p>}

        <h3>{t.fromFile}</h3>
        <label class="file-button">
          {t.chooseFile}
          <input
            type="file"
            accept=".js,text/javascript,application/javascript"
            onChange={(e) => {
              const file = (e.target as HTMLInputElement).files?.[0];
              if (file) run(async () => props.onOpen(await file.text(), file.name));
            }}
          />
        </label>

        <h3>{t.fromZotero}</h3>
        <ZoteroList tabUrl={props.tabUrl} run={run} onOpen={props.onOpen} />

        <h3>{t.fromGithub}</h3>
        <GithubList run={run} onOpen={props.onOpen} />
      </div>
    </div>
  );
}

function ZoteroList(props: { tabUrl?: string; run: (fn: () => Promise<void>) => void; onOpen: (raw: string, source: string) => void }) {
  const [online, setOnline] = useState<boolean | null>(null);
  const [forPage, setForPage] = useState<TranslatorInfo[] | null>(null);
  const [all, setAll] = useState<TranslatorInfo[] | null>(zoteroCache);
  const [query, setQuery] = useState('');

  useEffect(() => {
    (async () => {
      const ok = await zoteroAvailable();
      setOnline(ok);
      if (ok && props.tabUrl) setForPage(await zoteroTranslators(props.tabUrl).catch(() => []));
    })();
  }, []);

  if (online === null) return <p class="hint">{t.loading}</p>;
  if (!online) return <p class="hint">{t.zoteroOffline}</p>;

  const open = (tr: TranslatorInfo) => props.run(async () => props.onOpen(await zoteroTranslatorCode(tr), `Zotero: ${tr.label}`));
  const q = query.toLowerCase();
  const filtered = q && all ? all.filter((x) => x.label.toLowerCase().includes(q)).slice(0, 30) : [];

  return (
    <>
      <p class="hint">{t.zoteroForPage}:</p>
      <ul class="pick-list">
        {forPage?.length === 0 && <li class="hint">{t.none}</li>}
        {forPage?.map((tr) => (
          <li>
            <button type="button" class="link" onClick={() => open(tr)}>
              <strong>{tr.label}</strong>
              <span class="hint">{tr.lastUpdated}</span>
            </button>
          </li>
        ))}
      </ul>
      <input
        placeholder={`${t.zoteroAll} – ${t.search}`}
        value={query}
        onFocus={() => {
          if (!all) zoteroTranslators().then((list) => setAll((zoteroCache = list.sort((a, b) => a.label.localeCompare(b.label)))));
        }}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
      />
      {q && (
        <ul class="pick-list">
          {!all && <li class="hint">{t.loading}</li>}
          {all && filtered.length === 0 && <li class="hint">{t.none}</li>}
          {filtered.map((tr) => (
            <li>
              <button type="button" class="link" onClick={() => open(tr)}>
                {tr.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function GithubList(props: { run: (fn: () => Promise<void>) => void; onOpen: (raw: string, source: string) => void }) {
  const [files, setFiles] = useState<string[] | null>(githubCache);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const q = query.toLowerCase();
  const filtered = q && files ? files.filter((f) => f.toLowerCase().includes(q)).slice(0, 30) : [];

  return (
    <>
      <input
        placeholder={t.search}
        value={query}
        onFocus={() => {
          if (!files) {
            githubTranslatorFiles()
              .then((list) => setFiles((githubCache = list)))
              .catch((e) => setError(t.loadError(String(e.message ?? e))));
          }
        }}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
      />
      {error && <p class="bad">{error}</p>}
      {q && (
        <ul class="pick-list">
          {!files && !error && <li class="hint">{t.loading}</li>}
          {files && filtered.length === 0 && <li class="hint">{t.none}</li>}
          {filtered.map((f) => (
            <li>
              <button type="button" class="link" onClick={() => props.run(async () => props.onOpen(await githubTranslatorCode(f), `GitHub: ${f}`))}>
                {f.replace(/\.js$/, '')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
