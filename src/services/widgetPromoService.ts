import { Capacitor } from '@capacitor/core';
import { WidgetBridge, PinWidgetResult, WidgetProviderKey } from './widgetBridge';
import { getItem, getString, setItem } from './preferencesService';

export type WidgetCategory = 'services' | 'fuel' | 'expenses' | 'combined';
export type WidgetSizeKey = 'small' | 'wide' | 'large' | 'tall';

export interface WidgetVariantDef {
  key: WidgetProviderKey;
  category: WidgetCategory;
  sizeKey: WidgetSizeKey;
  /** Grid cells, e.g. "2×2" (symbols/digits only - no translation needed). */
  cells: string;
}

export interface WidgetCategoryDef {
  id: WidgetCategory;
  nameKey: string;
  descKey: string;
  variants: WidgetVariantDef[];
}

const SERVICE_KEYS: WidgetProviderKey[] = [
  'service_compact',
  'service_medium',
  'service_large',
  'service_tall',
];

/** Every widget provider exposed by the app, grouped for the discovery page. */
export const WIDGET_CATEGORIES: WidgetCategoryDef[] = [
  {
    id: 'services',
    nameKey: 'widgets.categories.services',
    descKey: 'widgets.descriptions.services',
    variants: [
      { key: 'service_compact', category: 'services', sizeKey: 'small', cells: '2×2' },
      { key: 'service_medium', category: 'services', sizeKey: 'wide', cells: '4×2' },
      { key: 'service_large', category: 'services', sizeKey: 'large', cells: '3×3' },
      { key: 'service_tall', category: 'services', sizeKey: 'tall', cells: '4×4' },
    ],
  },
  {
    id: 'fuel',
    nameKey: 'widgets.categories.fuel',
    descKey: 'widgets.descriptions.fuel',
    variants: [{ key: 'fuel', category: 'fuel', sizeKey: 'small', cells: '1×1' }],
  },
  {
    id: 'expenses',
    nameKey: 'widgets.categories.expenses',
    descKey: 'widgets.descriptions.expenses',
    variants: [{ key: 'expenses', category: 'expenses', sizeKey: 'small', cells: '1×1' }],
  },
  {
    id: 'combined',
    nameKey: 'widgets.categories.combined',
    descKey: 'widgets.descriptions.combined',
    variants: [
      { key: 'overview', category: 'combined', sizeKey: 'small', cells: '2×2' },
      { key: 'model_mileage', category: 'combined', sizeKey: 'wide', cells: '2×1' },
      { key: 'logo', category: 'combined', sizeKey: 'small', cells: '1×1' },
    ],
  },
];

export const ALL_WIDGET_VARIANTS: WidgetVariantDef[] = WIDGET_CATEGORIES.flatMap(c => c.variants);

export function getCategoryDef(id: WidgetCategory): WidgetCategoryDef | undefined {
  return WIDGET_CATEGORIES.find(c => c.id === id);
}

export function getVariantDef(key: WidgetProviderKey): WidgetVariantDef | undefined {
  return ALL_WIDGET_VARIANTS.find(v => v.key === key);
}

/** A category counts as installed when its primary provider has a live instance. */
export function isCategoryInstalled(
  counts: Record<string, number>,
  category: WidgetCategory
): boolean {
  if (category === 'services') {
    return SERVICE_KEYS.some(key => (counts[key] || 0) > 0);
  }
  if (category === 'fuel') return (counts.fuel || 0) > 0;
  if (category === 'expenses') return (counts.expenses || 0) > 0;
  return (counts.overview || 0) > 0;
}

export function hasAnyWidget(counts: Record<string, number>): boolean {
  return Object.values(counts).some(count => (count || 0) > 0);
}

export function getRemainingCategories(counts: Record<string, number>): WidgetCategoryDef[] {
  return WIDGET_CATEGORIES.filter(category => !isCategoryInstalled(counts, category.id));
}

/* -------------------------------------------------------------------------- */
/* Dashboard promotion persistence                                            */
/* -------------------------------------------------------------------------- */

const DASHBOARD_DISMISS_KEY = 'csr_widget_promo_dismissed';
const SUGGESTION_STATE_KEY = 'csr_widget_suggestion_state';

/** Contextual suggestions reappear at most once every two weeks per category. */
export const CONTEXTUAL_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;
/** "Maybe Later" hides that suggestion for two weeks. */
export const CONTEXTUAL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

interface SuggestionEntry {
  lastShownAt?: number;
  snoozeUntil?: number;
}

type SuggestionState = Partial<Record<WidgetCategory, SuggestionEntry>>;

export function isDashboardPromoDismissed(): boolean {
  return getString(DASHBOARD_DISMISS_KEY) === 'true';
}

export function dismissDashboardPromo(): void {
  setItem(DASHBOARD_DISMISS_KEY, 'true');
}

function readSuggestionState(): SuggestionState {
  return getItem<SuggestionState>(SUGGESTION_STATE_KEY) || {};
}

function writeSuggestionState(state: SuggestionState): void {
  setItem(SUGGESTION_STATE_KEY, state);
}

export function canShowContextualSuggestion(
  category: WidgetCategory,
  counts: Record<string, number>,
  now = Date.now()
): boolean {
  if (isCategoryInstalled(counts, category)) return false;
  const entry = readSuggestionState()[category];
  if (!entry) return true;
  if (entry.snoozeUntil && entry.snoozeUntil > now) return false;
  if (entry.lastShownAt && now - entry.lastShownAt < CONTEXTUAL_COOLDOWN_MS) return false;
  return true;
}

export function markContextualSuggestionShown(category: WidgetCategory): void {
  const state = readSuggestionState();
  state[category] = { ...state[category], lastShownAt: Date.now() };
  writeSuggestionState(state);
}

export function snoozeContextualSuggestion(category: WidgetCategory): void {
  const state = readSuggestionState();
  state[category] = { ...state[category], snoozeUntil: Date.now() + CONTEXTUAL_SNOOZE_MS };
  writeSuggestionState(state);
}

/* -------------------------------------------------------------------------- */
/* Pinning                                                                    */
/* -------------------------------------------------------------------------- */

export async function requestWidgetPin(provider: WidgetProviderKey): Promise<PinWidgetResult> {
  if (!Capacitor.isNativePlatform()) {
    return { requested: false, supported: false };
  }
  try {
    return await WidgetBridge.requestPinWidget({ provider });
  } catch (err) {
    console.error('[WidgetPromo] pin request failed', err);
    return { requested: false, supported: false };
  }
}
