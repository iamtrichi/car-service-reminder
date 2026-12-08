import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import i18n from '../i18n';
import { Vehicle, ServiceInterval, ServiceRecord, FuelRecord, VehicleDocument } from '../types';
import { calculateReminderStatus, getUpcomingServiceForecast } from './reminderService';
import { getDocumentStatus } from './documentService';
import { getExpenseStats } from './statsService';
import { formatCurrency } from './currencyService';
import { WidgetBridge } from './widgetBridge';

export type WidgetStatus = 'ok' | 'warning' | 'overdue';
export type WidgetHealth = 'good' | 'fair' | 'poor';

export interface WidgetMaintenanceItem {
  title: string;
  status: WidgetStatus;
  /** Localized remaining mileage/time summary (e.g. "1,200 km remaining • 20 days remaining"). */
  remainingText: string;
  /** Localized next-due line (e.g. "Next: 15,000 km" / "Next: 12/03/2027"). */
  nextDueText: string;
  /** Localized last-service line (e.g. "Last: 12,000 km"). */
  lastText: string;
  /** Percentage of the interval life still remaining (0..100); -1 when unknown. */
  percentRemaining: number;
}

export interface WidgetLabels {
  health: string;
  mileage: string;
  fuelThisMonth: string;
  totalExpenses: string;
  maintenance: string;
  other: string;
  nextService: string;
  expenses: string;
  fuelConsumption: string;
  thisMonth: string;
  addService: string;
  logFuel: string;
  expensesAction: string;
  nextReminder: string;
  last: string;
  next: string;
  noFuelData: string;
  noExpenseData: string;
  lastRefreshedJustNow: string;
  lastRefreshedMinutes: string;
  lastRefreshedHours: string;
  refresh: string;
}

export interface WidgetSummary {
  vehicleId: string;
  carName: string;
  carModel: string;
  brandName: string;
  modelName: string;
  brandLogoPath: string;
  odometerText: string;
  vehicleImageUrl: string;
  health: WidgetHealth;
  healthText: string;
  maintenance: WidgetMaintenanceItem[];
  reminderLine: string;
  fuelMonthText: string;
  fuelDetailText: string;
  fuelConsumptionText: string;
  expensesMonthText: string;
  maintenanceExpensesText: string;
  otherExpensesText: string;
  hasFuelData: boolean;
  hasExpenseData: boolean;
  /** Epoch millis when this summary was computed (used by the native "Last refreshed" footer). */
  publishedAtMs: number;
  labels: WidgetLabels;
}

export const WIDGET_SUMMARY_KEY = 'widget_summary';

interface RankedItem {
  item: WidgetMaintenanceItem;
  urgencyRank: number;
}

/** Locale-aware number formatting for the current app language. */
function locNum(n: number, fractionDigits?: number): string {
  try {
    return n.toLocaleString(i18n.language, fractionDigits != null
      ? { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }
      : undefined);
  } catch {
    return String(n);
  }
}

function locDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(i18n.language);
  } catch {
    return iso;
  }
}

/** Localized display name for a service type; custom (`other`) services use their stored name. */
function getServiceDisplayName(serviceType: string, fallbackName: string): string {
  if (serviceType === 'other') return fallbackName;
  const key = `serviceTypes.${serviceType}`;
  const translated = i18n.t(key);
  return translated === key ? fallbackName : translated;
}

function mapServiceStatus(status: 'overdue' | 'due_soon' | 'ok'): WidgetStatus {
  if (status === 'overdue') return 'overdue';
  if (status === 'due_soon') return 'warning';
  return 'ok';
}

function mapDocumentStatus(status: 'lifetime' | 'expired' | 'expiring_soon' | 'valid'): WidgetStatus {
  if (status === 'expired') return 'overdue';
  if (status === 'expiring_soon') return 'warning';
  return 'ok';
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Percentage of the interval's life still remaining (100 = fresh, 0 = due/overdue). */
function servicePercentRemaining(
  interval: ServiceInterval,
  remainingKm: number | null,
  remainingDays: number | null
): number {
  if (interval.intervalMileage && interval.intervalMileage > 0 && remainingKm !== null) {
    return clampPercent((Math.max(0, remainingKm) / interval.intervalMileage) * 100);
  }
  if (interval.intervalMonths && interval.intervalMonths > 0 && remainingDays !== null) {
    const totalDays = interval.intervalMonths * 30.4375;
    return clampPercent((Math.max(0, remainingDays) / totalDays) * 100);
  }
  return -1;
}

function serviceItem(interval: ServiceInterval, vehicle: Vehicle): RankedItem {
  const reminder = calculateReminderStatus(interval, vehicle);

  const parts: string[] = [];
  if (reminder.status === 'overdue') {
    if (reminder.remainingKm !== null) {
      parts.push(i18n.t('vehicleDetail.kmOverdue', { km: locNum(Math.abs(reminder.remainingKm)) }));
    }
    if (reminder.remainingDays !== null) {
      parts.push(i18n.t('vehicleDetail.daysOverdue', { days: Math.abs(reminder.remainingDays) }));
    }
  } else {
    if (reminder.remainingKm !== null) {
      parts.push(i18n.t('vehicleDetail.kmRemaining', { km: locNum(reminder.remainingKm) }));
    }
    if (reminder.remainingDays !== null) {
      parts.push(i18n.t('vehicleDetail.daysRemaining', { days: reminder.remainingDays }));
    }
    if (parts.length === 0 && reminder.nextDueKm !== null) {
      parts.push(i18n.t('vehicleDetail.atKm', { km: locNum(reminder.nextDueKm) }));
    }
  }

  let nextDueText = '';
  if (reminder.nextDueKm !== null) {
    nextDueText = `${i18n.t('widget.next')}: ${locNum(reminder.nextDueKm)} km`;
  } else if (reminder.nextDueDate) {
    nextDueText = `${i18n.t('widget.next')}: ${locDate(reminder.nextDueDate)}`;
  }

  let lastText = '';
  if (interval.lastPerformedMileage != null) {
    lastText = `${i18n.t('widget.last')}: ${locNum(interval.lastPerformedMileage)} km`;
  } else if (interval.lastPerformedDate) {
    lastText = `${i18n.t('widget.last')}: ${locDate(interval.lastPerformedDate)}`;
  }

  return {
    item: {
      title: getServiceDisplayName(interval.serviceType, interval.name),
      status: mapServiceStatus(reminder.status),
      remainingText: parts.join(' • '),
      nextDueText,
      lastText,
      percentRemaining: servicePercentRemaining(interval, reminder.remainingKm, reminder.remainingDays),
    },
    urgencyRank: reminder.remainingKm ?? reminder.remainingDays ?? Number.MAX_SAFE_INTEGER,
  };
}

function documentItem(document: VehicleDocument): RankedItem {
  const result = getDocumentStatus(document.expiryDate);
  let remainingText = '';
  switch (result.status) {
    case 'lifetime':
      remainingText = i18n.t('documents.lifetimeDoc');
      break;
    case 'expired':
      remainingText =
        (result.daysRemaining ?? -1) === 0
          ? i18n.t('documents.expiredToday')
          : i18n.t('documents.expiredDaysAgo', { days: Math.abs(result.daysRemaining ?? 0) });
      break;
    case 'expiring_soon':
      remainingText =
        (result.daysRemaining ?? 0) === 0
          ? i18n.t('documents.expiresToday')
          : i18n.t('documents.expiresInDays', { days: result.daysRemaining ?? 0 });
      break;
    case 'valid':
      remainingText = i18n.t('documents.valid');
      break;
  }

  let nextDueText = '';
  if (document.expiryDate) {
    nextDueText = `${i18n.t('widget.next')}: ${locDate(document.expiryDate)}`;
  }
  let lastText = '';
  if (document.issueDate) {
    lastText = `${i18n.t('widget.last')}: ${locDate(document.issueDate)}`;
  }

  return {
    item: {
      title: document.name,
      status: mapDocumentStatus(result.status),
      remainingText,
      nextDueText,
      lastText,
      percentRemaining: -1,
    },
    urgencyRank: result.daysRemaining ?? Number.MAX_SAFE_INTEGER,
  };
}

function statusLabel(status: WidgetStatus): string {
  if (status === 'overdue') return i18n.t('common.overdue');
  if (status === 'warning') return i18n.t('common.dueSoon');
  return i18n.t('common.ok');
}

/**
 * Builds the responsive widget summary for the first vehicle (its most urgent
 * service/document alerts plus this month's fuel and expense figures).
 */
export function buildWidgetSummary(
  vehicles: Vehicle[],
  intervals: ServiceInterval[],
  documents: VehicleDocument[],
  serviceRecords: ServiceRecord[],
  fuelRecords: FuelRecord[],
  brandLogoPath = ''
  ): WidgetSummary | null {
  if (vehicles.length === 0) return null;

  const primary = vehicles[0];

  const statusRank: Record<WidgetStatus, number> = { overdue: 0, warning: 1, ok: 2 };

  // Health is based on every service and document (unchanged behavior).
  const ranked: RankedItem[] = [];
  for (const interval of intervals) {
    if (interval.vehicleId === primary.id) ranked.push(serviceItem(interval, primary));
  }
  for (const document of documents) {
    if (document.vehicleId === primary.id) ranked.push(documentItem(document));
  }
  ranked.sort(
    (a, b) =>
      statusRank[a.item.status] - statusRank[b.item.status] || a.urgencyRank - b.urgencyRank
  );

  // "Next service" mirrors the Dashboard "Upcoming in 10,000 km" forecast:
  // overdue services + services due within 10,000 km (time-only ones within 30 days).
  const primaryIntervals = intervals.filter(i => i.vehicleId === primary.id);
  const forecast = getUpcomingServiceForecast(primary, primaryIntervals, null);
  const serviceItems = forecast.map(f => serviceItem(f.interval, primary).item);

  // Expiring/expired documents fill any leftover row after the service forecast.
  const docAlerts = documents
    .filter(d => d.vehicleId === primary.id)
    .map(documentItem)
    .filter(r => r.item.status !== 'ok')
    .sort(
      (a, b) =>
        statusRank[a.item.status] - statusRank[b.item.status] || a.urgencyRank - b.urgencyRank
    )
    .map(r => r.item);

  const maintenance = [...serviceItems, ...docAlerts].slice(0, 2);
  const leadAlert = serviceItems[0] ?? docAlerts[0] ?? null;

  // Overall health (primary vehicle, services + documents):
  // any overdue -> poor, else any due-soon -> fair, else good.
  let health: WidgetHealth = 'good';
  if (ranked.some(r => r.item.status === 'overdue')) {
    health = 'poor';
  } else if (ranked.some(r => r.item.status === 'warning')) {
    health = 'fair';
  }
  const healthText =
    health === 'poor'
      ? i18n.t('widget.healthPoor')
      : health === 'fair'
        ? i18n.t('widget.healthFair')
        : i18n.t('widget.healthGood');

  // This calendar month's spend for the primary vehicle (fuel + services + documents).
  const expenseStats = getExpenseStats({
    vehicles,
    serviceRecords,
    fuelRecords,
    vehicleDocuments: documents,
    vehicleId: primary.id,
    period: 'm1',
  });

  // This month's fuel/charge volume for the primary vehicle.
  const now = new Date();
  const monthFuels = fuelRecords.filter(r => {
    if (r.vehicleId !== primary.id || !r.date) return false;
    const d = new Date(r.date);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const fuelLiters = monthFuels
    .filter(r => (r.energyType || 'fuel') === 'fuel')
    .reduce((s, r) => s + (r.liters || 0), 0);
  const electricKwh = monthFuels
    .filter(r => r.energyType === 'electric')
    .reduce((s, r) => s + (r.liters || 0), 0);
  const refills = monthFuels.length;
  const hasFuelData = refills > 0;

  const volumeParts: string[] = [];
  if (fuelLiters > 0) volumeParts.push(`${locNum(fuelLiters, 1)} L`);
  if (electricKwh > 0) volumeParts.push(`${locNum(electricKwh, 1)} kWh`);
  const fuelDetailText =
    refills > 0
      ? [...volumeParts, `${locNum(refills)} ${i18n.t('widget.refills')}`].join(' · ')
      : '';

  let fuelConsumptionText = '';
  if (expenseStats.avgConsumption != null) {
    fuelConsumptionText = `${locNum(expenseStats.avgConsumption, 1)} L/100km`;
  } else if (expenseStats.avgKwhConsumption != null) {
    fuelConsumptionText = `${locNum(expenseStats.avgKwhConsumption, 1)} kWh/100km`;
  }

  const hasExpenseData = expenseStats.totalSpent > 0;

  const carName = primary.name || `${primary.make} ${primary.model}`.trim();
  const carModel = `${primary.make} ${primary.model}`.trim();

  return {
    vehicleId: primary.id,
    carName,
    carModel,
    brandName: primary.make || '',
    modelName: primary.model || '',
    brandLogoPath,
    odometerText: `${locNum(primary.currentMileage ?? 0)} km`,
    vehicleImageUrl: primary.imageUrl || '',
    health,
    healthText,
    maintenance,
    reminderLine: leadAlert
      ? `${i18n.t('widget.nextReminder')}: ${leadAlert.title} · ${statusLabel(leadAlert.status)}`
      : i18n.t('documents.upToDate'),
    fuelMonthText: hasFuelData ? formatCurrency(expenseStats.fuelSpent) : i18n.t('widget.noFuelData'),
    fuelDetailText,
    fuelConsumptionText,
    expensesMonthText: hasExpenseData ? formatCurrency(expenseStats.totalSpent) : i18n.t('widget.noExpenseData'),
    maintenanceExpensesText: formatCurrency(expenseStats.serviceSpent),
    otherExpensesText: formatCurrency(expenseStats.documentSpent),
    hasFuelData,
    hasExpenseData,
    publishedAtMs: Date.now(),
    labels: {
      health: i18n.t('widget.health'),
      mileage: i18n.t('widget.mileage'),
      fuelThisMonth: i18n.t('widget.fuelThisMonth'),
      totalExpenses: i18n.t('widget.totalExpenses'),
      maintenance: i18n.t('widget.maintenance'),
      other: i18n.t('widget.other'),
      nextService: i18n.t('widget.nextService'),
      expenses: i18n.t('widget.expenses'),
      fuelConsumption: i18n.t('widget.fuelConsumption'),
      thisMonth: i18n.t('widget.thisMonth'),
      addService: i18n.t('widget.addService'),
      logFuel: i18n.t('widget.logFuel'),
      expensesAction: i18n.t('widget.expensesAction'),
      nextReminder: i18n.t('widget.nextReminder'),
      last: i18n.t('widget.last'),
      next: i18n.t('widget.next'),
      noFuelData: i18n.t('widget.noFuelData'),
      noExpenseData: i18n.t('widget.noExpenseData'),
      lastRefreshedJustNow: i18n.t('widget.lastRefreshedJustNow'),
      lastRefreshedMinutes: i18n.t('widget.lastRefreshedMinutes'),
      lastRefreshedHours: i18n.t('widget.lastRefreshedHours'),
      refresh: i18n.t('widget.refresh'),
    },
  };
}

/**
 * Persists the summary as JSON under `widget_summary` (via @capacitor/preferences,
 * which lands in the native "CapacitorStorage" SharedPreferences file) and asks the
 * native WidgetBridgePlugin to refresh the home-screen widget.
 */
export async function publishWidgetSummary(summary: WidgetSummary | null): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Preferences.set({
      key: WIDGET_SUMMARY_KEY,
      value: summary ? JSON.stringify(summary) : '',
    });
  } catch (err) {
    console.error('[WidgetService] failed to persist widget summary', err);
    return;
  }
  try {
    await WidgetBridge.reloadWidget();
  } catch (err) {
    console.error('[WidgetService] failed to reload widget', err);
  }
}
