// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Sondre Bogen-Straume

// Projects are kept in extension storage so work can be resumed later.

import type { TestCase } from '@/lib/generator';
import { migrateSpec, type TranslatorSpec } from '@/lib/model';

export interface Project {
  spec: TranslatorSpec;
  tests: TestCase[];
  /** Raw file this project was opened from, used by the "keep original code" mode. */
  original?: string;
  importInfo?: { origin: 'embedded' | 'parsed'; warnings: string[]; complete: boolean; source: string };
  output: { mode: 'generate' | 'preserve'; embedSpec: boolean };
  updatedAt: number;
}

type ProjectMap = Record<string, Project>;

export async function loadProjects(): Promise<ProjectMap> {
  const { projects } = await browser.storage.local.get('projects');
  // Projects saved by earlier versions are brought up to the current spec format
  const map = (projects as ProjectMap) ?? {};
  for (const p of Object.values(map)) p.spec = migrateSpec(p.spec);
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
