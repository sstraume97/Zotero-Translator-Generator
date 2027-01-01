// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Projects are kept in extension storage so work can be resumed later.

import type { LanguageChoice } from '@/lib/i18n';
import { defaultBridge, type BridgeSettings } from '@/lib/claude';
import { openCode, type CodeState } from '@/lib/codeProject';
import type { TestCase } from '@/lib/generator';
import { migrateSpec, type TranslatorSpec } from '@/lib/model';
import { parseTranslatorFile } from '@/lib/translatorFile';

export interface Project {
  spec: TranslatorSpec;
  tests: TestCase[];
  /** The code when it is edited directly ('preserve'), or the file the project was opened from. */
  code?: CodeState;
  importInfo?: { origin: 'embedded' | 'parsed'; warnings: string[]; complete: boolean; source: string };
  /** 'generate': the code is made from the settings; 'preserve': the settings are read from the code. */
  output: { mode: 'generate' | 'preserve'; embedSpec: boolean };
  updatedAt: number;
}

type ProjectMap = Record<string, Project>;

export async function loadProjects(): Promise<ProjectMap> {
  const { projects } = await browser.storage.local.get('projects');
  // Projects saved by earlier versions are brought up to the current spec format
  const map = (projects as ProjectMap) ?? {};
  for (const p of Object.values(map) as (Project & { original?: string })[]) {
    p.spec = migrateSpec(p.spec);
    // Before 0.6.0 the opened file was stored as it was, and could not be edited
    if (p.original !== undefined) {
      const opened = openCode(parseTranslatorFile(p.original), p.spec);
      p.code = opened.code;
      if (p.output.mode === 'preserve') p.spec = opened.spec;
      delete p.original;
    }
  }
  return map;
}

export async function saveProject(p: Project): Promise<void> {
  const projects = await loadProjects();
  projects[p.spec.meta.translatorID] = { ...p, updatedAt: Date.now() };
  await browser.storage.local.set({ projects, currentId: p.spec.meta.translatorID });
}

export async function deleteProject(id: string): Promise<void> {
  const projects = await loadProjects();
  delete projects[id];
  await browser.storage.local.set({ projects });
}

/** Moves a project to a new key after its translator ID changed. */
export async function renameProject(oldId: string, p: Project): Promise<void> {
  const projects = await loadProjects();
  delete projects[oldId];
  projects[p.spec.meta.translatorID] = { ...p, updatedAt: Date.now() };
  await browser.storage.local.set({ projects, currentId: p.spec.meta.translatorID });
}

export async function currentProjectId(): Promise<string | undefined> {
  const { currentId } = await browser.storage.local.get('currentId');
  return currentId as string | undefined;
}

export async function getCreatorName(): Promise<string> {
  const { creatorName } = await browser.storage.local.get('creatorName');
  return (creatorName as string) ?? '';
}

export async function setCreatorName(name: string): Promise<void> {
  await browser.storage.local.set({ creatorName: name });
}

export async function getBridge(): Promise<BridgeSettings> {
  const { claudeBridge } = await browser.storage.local.get('claudeBridge');
  return { ...defaultBridge(), ...(claudeBridge as Partial<BridgeSettings> | undefined) };
}

export async function setBridge(settings: BridgeSettings): Promise<void> {
  await browser.storage.local.set({ claudeBridge: settings });
}

export async function getLanguageChoice(): Promise<LanguageChoice> {
  const { language } = await browser.storage.local.get('language').catch(() => ({ language: undefined }));
  return language === 'en' || language === 'nb' ? language : 'auto';
}

export async function setLanguageChoice(language: LanguageChoice): Promise<void> {
  await browser.storage.local.set({ language });
}
