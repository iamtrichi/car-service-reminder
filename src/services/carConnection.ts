import { Capacitor, registerPlugin } from '@capacitor/core';

export interface PairedDevice {
  name: string;
  address: string;
}

export interface VehicleMapping {
  address: string;
  vehicleId: string;
}

/** A trip recorded natively by the foreground tracking service. */
export interface PendingSession {
  vehicleId: string;
  startedAt: number; // epoch ms
  endedAt: number; // epoch ms
  distanceMeters: number;
  endLat?: number;
  endLng?: number;
}

export interface CarConnectionPlugin {
  getSdkInt(): Promise<{ sdkInt: number }>;
  getPairedDevices(): Promise<{ devices: PairedDevice[]; permissionRequired?: boolean }>;
  setConfig(options: { enabled: boolean; mappings: VehicleMapping[] }): Promise<void>;
  getStatus(): Promise<{ enabled: boolean; connectedAddress?: string; pendingCount: number }>;
  getPendingSessions(): Promise<{ sessions: PendingSession[] }>;
  clearPendingSessions(): Promise<void>;
  reverseGeocode(options: { lat: number; lng: number }): Promise<{ address?: string; fullAddress?: string }>;
  requestPermissions(): Promise<Record<string, string>>;
  checkPermissions(): Promise<Record<string, string>>;
}

export const CarConnection = registerPlugin<CarConnectionPlugin>('CarConnection');

/** True only on a native Android build where the CarConnection plugin exists. */
export function isCarTrackingAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
