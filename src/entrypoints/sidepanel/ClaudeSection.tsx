// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Claude Code: explains, analyses and fixes the code through the local bridge.

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  addedHosts,
  applyEdits,
  askClaude,
  bridgeStatus,
  BridgeFailure,
  buildPrompt,
  defaultBridge,
  MODELS,
  pageForClaude,
  parseAnswer,
  type BridgeSettings,
  type ClaudeAction,
  type ClaudeRequest,
} from '@/lib/claude';
import type { CodeInfo } from '@/lib/codeLinks';
import { t } from '@/lib/i18n';
import { ReviewEditor } from './CodeEditor';
import { Field, Section } from './components';
import { Markdown } from './Markdown';
import { getBridge, setBridge } from './store';

/** What the panel knows that is worth sending with a question. */
export type ClaudeContext = Pick<ClaudeRequest, 'label' | 'target' | 'notUnderstood' | 'url' | 'result' | 'tests'>;

export interface ClaudeQuestion {
  action: ClaudeAction;
  selection?: ClaudeRequest['selection'];
  n: number;
}

interface Exchange {
  question: string;
  answer: string;
}

interface Suggestion {
  before: string;
  after: string;
  failed: number;
}

export function ClaudeSection(props: {
  code: string;
  context: ClaudeContext;
  /** The page's HTML, read when it is sent */
  readPage: () => Promise<string | null>;
  /** Reads the settings from suggested code, to show what it changes for the panel */
  understood: (code: string) => { info: CodeInfo; error?: string };
  onApply: (code: string) => void;
  /** Asked from elsewhere in the panel */
  question: ClaudeQuestion | null;
  hasProblem: boolean;
}) {
  const [bridge, setBridgeState] = useState<BridgeSettings>(defaultBridge());
  const [version, setVersion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState('');
  const [history, setHistory] = useState<Exchange[]>([]);
  const [instruction, setInstruction] = useState('');
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [edited, setEdited] = useState('');
  const abort = useRef<AbortController | undefined>(undefined);
  const section = useRef<HTMLDivElement>(null);

  const describe = (e: unknown) => (e instanceof BridgeFailure ? t.bridgeErrors[e.code](e.message) : String((e as Error).message ?? e));
  const save = (change: Partial<BridgeSettings>) => {
    const next = { ...bridge, ...change };
    setBridgeState(next);
    setBridge(next);
    return next;
  };

  const connect = async (s: BridgeSettings) => {
    setError(null);
    try {
      setVersion(await bridgeStatus(s));
      return true;
    } catch (e) {
      setVersion(null);
      setError(describe(e));
      return false;
    }
  };

  useEffect(() => {
    // Look quietly at first; the bridge is optional
    getBridge().then(async (s) => {
      setBridgeState(s);
      if (s.token) setVersion(await bridgeStatus(s).catch(() => null));
    });
    return () => abort.current?.abort();
  }, []);

  const ask = async (action: ClaudeAction, selection?: ClaudeRequest['selection']) => {
    if (asking) return;
    if (!version && !(bridge.token && (await connect(bridge)))) return;
    const code = props.code;
    const typed = instruction.trim();
    setAsking(true);
    setAnswer('');
    setError(null);
    setSuggestion(null);
    const controller = (abort.current = new AbortController());
    const question = [t.claudeActions[action], selection && t.line(selection.line), typed].filter(Boolean).join(' – ');
    try {
      const html = bridge.sendPage ? await props.readPage() : null;
      const prompt = buildPrompt({
        action,
        language: t.languageCode,
        code,
        ...props.context,
        instruction: typed,
        selection,
        html: html ? pageForClaude(html) : undefined,
        history: history.slice(-3),
      });
      const full = await askClaude(bridge, prompt, setAnswer, controller.signal);
      const { text, edits } = parseAnswer(full);
      setHistory((h) => [...h, { question, answer: full }]);
      setAnswer('');
      setInstruction('');
      if (edits.length) {
        const r = applyEdits(code, edits);
        if (r.code !== code || r.failed.length) {
          setSuggestion({ before: code, after: r.code, failed: r.failed.length });
          setEdited(r.code);
        }
      } else if (!text) setError(t.noAnswer);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(describe(e));
      if (e instanceof BridgeFailure && ['offline', 'token'].includes(e.code)) setVersion(null);
    } finally {
      setAsking(false);
    }
  };

  useEffect(() => {
    if (!props.question) return;
    setOpen(true);
    requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    ask(props.question.action, props.question.selection);
  }, [props.question?.n]);

  const streaming = asking ? parseAnswer(answer).text : '';
  const outdated = suggestion && suggestion.before !== props.code;
  const review = suggestion && suggestion.after !== suggestion.before ? props.understood(edited) : null;
  const hosts = suggestion ? addedHosts(suggestion.before, edited) : [];
  const customBefore = suggestion ? props.understood(suggestion.before).info.blocks.length : 0;

  const downloadBridge = () => {
    const a = Object.assign(document.createElement('a'), { href: browser.runtime.getURL('/claude-bridge.mjs' as never), download: 'claude-bridge.mjs' });
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div ref={section}>
      <Section title="Claude Code" open={open} badge={<span class={`count ${version ? 'good' : ''}`}>{version ? t.connected : t.notConnected}</span>}>
        {!version && (
          <>
            <p class="hint">{t.bridgeIntro}</p>
            <ol class="steps">
              <li>{t.bridgeStep1} <button type="button" class="small" onClick={downloadBridge}>{t.downloadBridge}</button></li>
              <li>{t.bridgeStep2} <code>node claude-bridge.mjs</code></li>
              <li>{t.bridgeStep3}</li>
            </ol>
            <form class="row" onSubmit={(e) => { e.preventDefault(); connect(bridge); }}>
              <Field label={t.pairingCode}>
                <input class="mono" type="password" autocomplete="off" value={bridge.token} onInput={(e) => save({ token: (e.target as HTMLInputElement).value.trim() })} />
              </Field>
              <Field label={t.port}>
                <input type="number" min={1} max={65535} value={bridge.port} onInput={(e) => save({ port: Number((e.target as HTMLInputElement).value) || defaultBridge().port })} />
              </Field>
              <button type="submit" class="primary" disabled={!bridge.token}>{t.connect}</button>
            </form>
          </>
        )}

        {version && (
          <>
            {history.length > 0 && (
              <button type="button" class="link-button" onClick={() => { setHistory([]); setSuggestion(null); setError(null); }}>{t.clearAnswers}</button>
            )}
            {history.map((h, i) => {
              const { text } = parseAnswer(h.answer);
              return (
                <details class="answer" open={i === history.length - 1} key={i}>
                  <summary>{h.question}</summary>
                  <Markdown text={text} />
                </details>
              );
            })}
            {asking && (
              <div class="answer" aria-live="polite" aria-busy="true">
                {streaming && <Markdown text={streaming} />}
                <p class="hint">
                  {answer && streaming.length < answer.trim().length ? t.writingChange : t.claudeWorking}{' '}
                  <button type="button" class="small" onClick={() => abort.current?.abort()}>{t.stop}</button>
                </p>
              </div>
            )}

            {suggestion && (
              <div class="suggestion">
                <strong>{t.suggestion}</strong>
                {suggestion.failed > 0 && <p class="banner warn inline">{t.editsFailed(suggestion.failed)}</p>}
                {outdated && <p class="banner warn inline">{t.suggestionOutdated}</p>}
                {review && (
                  <>
                    {review.error && <p class="banner warn inline">{t.suggestionSyntax(review.error)}</p>}
                    {hosts.length > 0 && <p class="banner warn inline">{t.newHosts(hosts.join(', '))}</p>}
                    <p class="hint">{t.suggestionHint}{!review.error && customBefore !== review.info.blocks.length ? ` ${t.customChange(customBefore, review.info.blocks.length)}` : ''}</p>
                    <ReviewEditor before={suggestion.before} after={suggestion.after} onChange={setEdited} />
                  </>
                )}
                <div class="buttons">
                  {review && (
                    <button type="button" class="primary" disabled={!!outdated || !!review.error} onClick={() => { props.onApply(edited); setSuggestion(null); }}>{t.useSuggestion}</button>
                  )}
                  <button type="button" onClick={() => setSuggestion(null)}>{t.discard}</button>
                </div>
              </div>
            )}

            <textarea
              rows={2}
              value={instruction}
              placeholder={t.claudePlaceholder}
              aria-label={t.claudePlaceholder}
              onInput={(e) => setInstruction((e.target as HTMLTextAreaElement).value)}
            />
            <div class="buttons">
              <button type="button" class="primary" disabled={asking || !instruction.trim()} onClick={() => ask('question')}>{t.claudeActions.question}</button>
              {(['explain', 'analyse', 'fix', 'simplify'] as ClaudeAction[]).map((a) => (
                <button type="button" disabled={asking} title={t.claudeActionHints[a]} class={a === 'fix' && props.hasProblem ? 'attention' : ''} onClick={() => ask(a)}>
                  {t.claudeActions[a]}
                </button>
              ))}
            </div>
            <div class="row">
              <Field label={t.model}>
                <select value={bridge.model} onChange={(e) => save({ model: (e.target as HTMLSelectElement).value as BridgeSettings['model'] })}>
                  {MODELS.map((m) => <option value={m}>{m ? m[0].toUpperCase() + m.slice(1) : t.defaultModel}</option>)}
                </select>
              </Field>
            </div>
            <label class="check small">
              <input type="checkbox" checked={bridge.sendPage} onChange={(e) => save({ sendPage: (e.target as HTMLInputElement).checked })} />
              {t.sendPage}
            </label>
            <p class="hint">{t.claudePrivacy}</p>
          </>
        )}
        {error && <p class="banner warn inline" role="alert">{error}</p>}
      </Section>
    </div>
  );
}
