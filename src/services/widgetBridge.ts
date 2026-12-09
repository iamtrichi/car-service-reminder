import { registerPlugin } from '@capacitor/core';

/** Stable provider keys shared with WidgetBridgePlugin.kt. */
export type WidgetProviderKey =
  | 'service_compact'
  | 'service_medium'
  | 'service_large'
  | 'service_tall'
  | 'overview'
  | 'model_mileage'
  | 'logo'
  | 'fuel'
  | 'expenses';

export interface WidgetStatus {
  /** True when the current launcher supports in-app widget pinning (API 26+). */
  supported: boolean;
  /** Number of live home-screen instances per provider key (0 when none). */
  counts: Record<string, number>;
}

export interface PinWidgetResult {
  /** True when the pin request was dispatched (NOT proof the widget was added). */
  requested: boolean;
  supported: boolean;
}

export interface WidgetBridgePlugin {
  reloadWidget(): Promise<void>;
  getWidgetStatus(): Promise<WidgetStatus>;
  requestPinWidget(options: { provider: WidgetProviderKey }): Promise<PinWidgetResult>;
}

export const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');
