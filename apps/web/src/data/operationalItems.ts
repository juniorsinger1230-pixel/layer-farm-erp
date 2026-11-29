import { useMemo } from 'react';
import { realToUxRole } from '../auth/roleMapping';
import { canCreatePage, canReadPage, canUpdatePage } from '../auth/permissions';
import type { AuthMe } from '../auth/types';
import { PAGES } from './registry';
import { getRoleJourneys } from './uxModel';

export interface OperationalItem {
  id: string;
  title: string;
  description: string;
  route: string;
  priority: 'P0' | 'P1' | 'P2';
  kind: 'task' | 'journey';
}

export function buildOperationalItems(profile: AuthMe | null, mobile: boolean): OperationalItem[] {
  if (!profile) return [];
  const prefix = mobile ? '/h5' : '/app';
  const pageItems = PAGES
    .filter((page) => canReadPage(profile, page.pageId))
    .filter((page) => canCreatePage(profile, page.pageId) || canUpdatePage(profile, page.pageId))
    .map<OperationalItem>((page) => ({
      id: `page-${page.pageId}`,
      title: page.title,
      description: page.description,
      route: `${prefix}/${page.pageId}`,
      priority: page.priority,
      kind: 'task',
    }));

  const primaryRole = profile.roles[0] ?? 'admin';
  const journeyItems = getRoleJourneys(realToUxRole[primaryRole])
    .map<OperationalItem>((journey) => ({
      id: `journey-${journey.id}`,
      title: journey.title,
      description: journey.goal,
      route: `${prefix}/journeys?journey=${encodeURIComponent(journey.id)}`,
      priority: journey.priority,
      kind: 'journey',
    }));

  const priorityWeight = { P0: 0, P1: 1, P2: 2 };
  return [...pageItems, ...journeyItems].sort(
    (a, b) => priorityWeight[a.priority] - priorityWeight[b.priority] || a.title.localeCompare(b.title),
  );
}

export function useOperationalItems(profile: AuthMe | null, mobile: boolean): OperationalItem[] {
  return useMemo(() => buildOperationalItems(profile, mobile), [profile, mobile]);
}
