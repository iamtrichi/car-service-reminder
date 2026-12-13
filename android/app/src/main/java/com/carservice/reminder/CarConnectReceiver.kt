package com.carservice.reminder

import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Manifest-declared receiver for Bluetooth ACL connect/disconnect events.
 *
 * Bluetooth ACL broadcasts are exempt from the Android 12+ background
 * foreground-service-start restrictions, so this can wake the tracking
 * service even when the app UI is closed. Only events from a device that is
 * mapped to a vehicle (and only while auto-mileage is enabled) are acted on.
 */
class CarConnectReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != BluetoothDevice.ACTION_ACL_CONNECTED &&
            action != BluetoothDevice.ACTION_ACL_DISCONNECTED
        ) {
            return
        }
        if (!CarConnectionPrefs.isEnabled(context)) return

        val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
        }

        val address = try {
            device?.address
        } catch (e: SecurityException) {
            null
        } ?: return

        val vehicleId = CarConnectionPrefs.vehicleForAddress(context, address) ?: return

        if (action == BluetoothDevice.ACTION_ACL_CONNECTED) {
            CarConnectionPrefs.setLastConnected(context, address)
            MileageTrackingService.start(context, vehicleId, address)
        } else if (CarConnectionPrefs.getLastConnected(context)?.equals(address, true) == true) {
            CarConnectionPrefs.setLastConnected(context, null)
            MileageTrackingService.stop(context, vehicleId, address)
        }
    }
}
