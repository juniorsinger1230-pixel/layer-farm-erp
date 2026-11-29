import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useOnlineStatus } from '../auth/OnlineStatusContext';
import pageApiMap from '../generated/page-api-map.json';
import type { MappedPageContract } from '../auth/permissions';

export type DraftStatus = 'waiting' | 'syncing' | 'failed';

export type OfflineDraft = {
  id: string;
  pageId: string;
  createdAt: string;
  payload: Record<string, unknown>;
  status: DraftStatus;
  error?: string;
};

type OfflineDraftContextValue = {
  drafts: OfflineDraft[];
  saveDraft: (pageId: string, payload: Record<string, unknown>) => void;
  removeDraft: (id: string) => void;
  syncDrafts: () => Promise<void>;
};

const STORAGE_KEY = 'layer-farm-offline-drafts';
const OfflineDraftContext = createContext<OfflineDraftContextValue | null>(null);

function readDrafts(): OfflineDraft[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed as OfflineDraft[] : [];
  } catch {
    return [];
  }
}

export function OfflineDraftProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const { isOnline } = useOnlineStatus();
  const [drafts, setDrafts] = useState<OfflineDraft[]>(readDrafts);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
  }, [drafts]);

  const updateDraft = (id: string, patch: Partial<OfflineDraft>): void => {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...patch } : draft));
  };

  const saveDraft = (pageId: string, payload: Record<string, unknown>): void => {
    const draft: OfflineDraft = {
      id: crypto.randomUUID(),
      pageId,
      createdAt: new Date().toISOString(),
      payload,
      status: 'waiting',
    };
    setDrafts((current) => [draft, ...current]);
  };

  const removeDraft = (id: string): void => {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  };

  const syncDrafts = async (): Promise<void> => {
    if (!isOnline) return;
    const pending = drafts.filter((draft) => draft.status !== 'syncing');
    for (const draft of pending) {
      const contract = (pageApiMap.mapped as Record<string, MappedPageContract>)[draft.pageId];
      if (!contract?.path) {
        updateDraft(draft.id, { status: 'failed', error: 'Missing API contract' });
        continue;
      }
      updateDraft(draft.id, { status: 'syncing' });
      try {
        await api(contract.path, { method: 'POST', body: JSON.stringify(draft.payload) });
        setDrafts((current) => current.filter((item) => item.id !== draft.id));
      } catch (error) {
        updateDraft(draft.id, {
          status: 'failed',
          error: error instanceof Error ? error.message : 'Synchronization failed',
        });
      }
    }
  };

  const value = useMemo(
    () => ({ drafts, saveDraft, removeDraft, syncDrafts }),
    [drafts, isOnline],
  );

  return <OfflineDraftContext.Provider value={value}>{children}</OfflineDraftContext.Provider>;
}

export function useOfflineDrafts(): OfflineDraftContextValue {
  const context = useContext(OfflineDraftContext);
  if (!context) throw new Error('useOfflineDrafts must be used within OfflineDraftProvider');
  return context;
}
