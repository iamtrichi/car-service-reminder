import { useVehicleStore } from '../store/vehicleStore';
import { getString, setItem } from './preferencesService';
import {
  CarConnection,
  isCarTrackingAvailable,
  PendingSession,
  VehicleMapping,
} from './carConnection';
import { Trip, Vehicle } from '../types';

const AUTO_MILEAGE_KEY = 'csr_auto_mileage_enabled';

/** Trips shorter than this are treated as noise (parking move) — no trip record. */
export const TRIP_MIN_KM = 0.5;

/** Whether the user has turned on automatic mileage tracking (default off). */
export function isAutoMileageEnabled(): boolean {
  return getString(AUTO_MILEAGE_KEY) === 'true';
}

export function setAutoMileageEnabled(enabled: boolean): void {
  setItem(AUTO_MILEAGE_KEY, enabled ? 'true' : 'false');
}

/** Build the address→vehicle mapping pushed to the native layer. */
export function buildMappings(vehicles: Vehicle[]): VehicleMapping[] {
  return vehicles
    .filter(v => !!v.bluetoothDeviceAddress)
    .map(v => ({ address: v.bluetoothDeviceAddress as string, vehicleId: v.id }));
}

/**
 * Push the enabled flag + current mappings to native storage so the manifest
 * receiver and tracking service know what to do even when the app is closed.
 */
export async function syncAutoMileageConfig(vehicles?: Vehicle[]): Promise<void> {
  if (!isCarTrackingAvailable()) return;
  const list = vehicles ?? useVehicleStore.getState().vehicles;
  const enabled = isAutoMileageEnabled() && list.some(v => !!v.bluetoothDeviceAddress);
  try {
    await CarConnection.setConfig({ enabled, mappings: buildMappings(list) });
  } catch (error) {
    console.error('[AutoMileage] setConfig failed', error);
  }
}

async function resolveParkedAt(session: PendingSession): Promise<string | undefined> {
  if (session.endLat == null || session.endLng == null) return undefined;
  try {
    const geo = await CarConnection.reverseGeocode({
      lat: session.endLat,
      lng: session.endLng,
    });
    if (geo.address) return geo.address;
    if (geo.fullAddress) return geo.fullAddress;
  } catch {
    // fall through to coordinates
  }
  return `${session.endLat.toFixed(5)}, ${session.endLng.toFixed(5)}`;
}

/**
 * Convert pending native sessions into trip records. Always refreshes the
 * vehicle's last-parked location; only creates a trip when the distance is
 * above the noise threshold. Mileage is NOT added here — the user must verify.
 */
export async function reconcilePendingTrips(): Promise<void> {
  if (!isCarTrackingAvailable()) return;

  let sessions: PendingSession[] = [];
  try {
    const response = await CarConnection.getPendingSessions();
    sessions = response.sessions ?? [];
  } catch (error) {
    console.error('[AutoMileage] getPendingSessions failed', error);
    return;
  }
  if (sessions.length === 0) return;

  for (const session of sessions) {
    const state = useVehicleStore.getState();
    if (!state.vehicles.some(v => v.id === session.vehicleId)) continue;

    const parkedAt = await resolveParkedAt(session);
    if (session.endLat != null && session.endLng != null) {
      state.updateLastParked(session.vehicleId, {
        lat: session.endLat,
        lng: session.endLng,
        address: parkedAt,
      });
    }

    const distanceKm = session.distanceMeters / 1000;
    if (distanceKm >= TRIP_MIN_KM) {
      const trip: Trip = {
        id: `trip_${session.endedAt}_${Math.random().toString(36).slice(2, 8)}`,
        vehicleId: session.vehicleId,
        startedAt: new Date(session.startedAt).toISOString(),
        endedAt: new Date(session.endedAt).toISOString(),
        distanceKm: Math.round(distanceKm * 10) / 10,
        status: 'needs_review',
        parkedAt,
        parkedLat: session.endLat,
        parkedLng: session.endLng,
        source: 'auto',
      };
      state.addTrip(trip);
    }
  }

  try {
    await CarConnection.clearPendingSessions();
  } catch (error) {
    console.error('[AutoMileage] clearPendingSessions failed', error);
  }
}

/** Called on app start and whenever the vehicle list / mappings change. */
export async function initAutoMileage(): Promise<void> {
  if (!isCarTrackingAvailable()) return;
  await syncAutoMileageConfig();
  await reconcilePendingTrips();
}

/**
 * Request the runtime permissions the tracker needs. Returns false when the
 * essential Bluetooth/location permissions were not granted.
 */
export async function requestAutoMileagePermissions(): Promise<boolean> {
  if (!isCarTrackingAvailable()) return false;
  try {
    const { sdkInt } = await CarConnection.getSdkInt();
    const result = await CarConnection.requestPermissions();
    const bluetoothOk = sdkInt < 31 || result.bluetoothConnect === 'granted';
    const locationOk = result.location === 'granted';
    return bluetoothOk && locationOk;
  } catch (error) {
    console.error('[AutoMileage] requestPermissions failed', error);
    return false;
  }
}
