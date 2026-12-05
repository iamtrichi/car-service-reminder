import { registerPlugin } from '@capacitor/core';

export interface WidgetBridgePlugin {
  reloadWidget(): Promise<void>;
}

export const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');
