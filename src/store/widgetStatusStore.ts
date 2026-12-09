import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { WidgetBridge } from '../services/widgetBridge';

interface WidgetStatusState {
  /** True once a status read (native or web fallback) has completed. */
  ready: boolean;
  /** True when the launcher supports in-app widget pinning. */
  supported: boolean;
  /** Live home-screen instance count per provider key. */
  counts: Record<string, number>;
  loading: boolean;
  refresh: () => Promise<void>;
}

/** Shared in-flight read so concurrent callers await the same native query. */
let refreshPromise: Promise<void> | null = null;

/**
 * Centralized, cached widget-installation state. Every screen reads from this
 * store and calls refresh() on app foreground / page enter, so status is shared
 * without polling.
 */
export const useWidgetStatusStore = create<WidgetStatusState>((set) => ({
  ready: false,
  supported: false,
  counts: {},
  loading: false,

  refresh: () => {
    if (!Capacitor.isNativePlatform()) {
      set({ ready: true, supported: false, counts: {}, loading: false });
      return Promise.resolve();
    }
    if (refreshPromise) return refreshPromise;

    set({ loading: true });
    refreshPromise = (async () => {
      try {
        const status = await WidgetBridge.getWidgetStatus();
        set({
          ready: true,
          supported: !!status.supported,
          counts: status.counts || {},
        });
      } catch (err) {
        console.error('[WidgetStatus] failed to read widget status', err);
        set({ ready: true });
      } finally {
        set({ loading: false });
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  },
}));

export function getProviderCount(counts: Record<string, number>, key: string): number {
  return counts[key] || 0;
}

export function isProviderInstalled(counts: Record<string, number>, key: string): boolean {
  return getProviderCount(counts, key) > 0;
}
