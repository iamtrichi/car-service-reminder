package com.carservice.reminder

import android.Manifest
import android.bluetooth.BluetoothManager
import android.content.Context
import android.location.Geocoder
import android.os.Build
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Bridge for the "automatic mileage" feature:
 *  - lists paired Bluetooth devices so the user can assign a car to a vehicle,
 *  - pushes the address→vehicle mapping + enabled flag to native storage,
 *  - exposes pending trip sessions recorded by [MileageTrackingService],
 *  - reverse-geocodes the last parked position.
 *
 * Trip recording itself happens in the foreground service, which can run while
 * the web layer is asleep; see [MileageTrackingService] and [CarConnectReceiver].
 */
@CapacitorPlugin(
    name = "CarConnection",
    permissions = [
        Permission(
            alias = "bluetoothConnect",
            strings = [Manifest.permission.BLUETOOTH_CONNECT]
        ),
        Permission(
            alias = "location",
            strings = [
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ]
        ),
        Permission(
            alias = "backgroundLocation",
            strings = [Manifest.permission.ACCESS_BACKGROUND_LOCATION]
        ),
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        )
    ]
)
class CarConnectionPlugin : Plugin() {

    private val geocodeExecutor = Executors.newSingleThreadExecutor()

    @PluginMethod
    fun getSdkInt(call: PluginCall) {
        val result = JSObject()
        result.put("sdkInt", Build.VERSION.SDK_INT)
        call.resolve(result)
    }

    @PluginMethod
    fun getPairedDevices(call: PluginCall) {
        val result = JSObject()
        val devicesArray = JSArray()

        if (!hasBluetoothPermission()) {
            result.put("devices", devicesArray)
            result.put("permissionRequired", true)
            call.resolve(result)
            return
        }

        try {
            val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
            val adapter = manager?.adapter
            if (adapter != null && adapter.isEnabled && adapter.bondedDevices != null) {
                for (device in adapter.bondedDevices) {
                    val entry = JSObject()
                    entry.put("address", device.address)
                    entry.put("name", try {
                        device.name ?: device.address
                    } catch (e: SecurityException) {
                        device.address
                    })
                    devicesArray.put(entry)
                }
            }
        } catch (e: SecurityException) {
            result.put("devices", devicesArray)
            result.put("permissionRequired", true)
            call.resolve(result)
            return
        }

        result.put("devices", devicesArray)
        call.resolve(result)
    }

    /**
     * Persists the enabled flag and the current address→vehicle mapping. Called
     * whenever the user toggles the feature or edits a vehicle's car device.
     */
    @PluginMethod
    fun setConfig(call: PluginCall) {
        val enabled = call.getBoolean("enabled") ?: false
        val mappingsArray = call.getArray("mappings") ?: JSArray()

        val mappings = mutableMapOf<String, String>()
        for (i in 0 until mappingsArray.length()) {
            val entry = mappingsArray.optJSONObject(i) ?: continue
            val address = entry.optString("address").uppercase()
            val vehicleId = entry.optString("vehicleId")
            if (address.isNotBlank() && vehicleId.isNotBlank()) {
                mappings[address] = vehicleId
            }
        }

        CarConnectionPrefs.setMappings(context, mappings)
        CarConnectionPrefs.setEnabled(context, enabled)
        call.resolve()
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val result = JSObject()
        result.put("enabled", CarConnectionPrefs.isEnabled(context))
        val lastConnected = CarConnectionPrefs.getLastConnected(context)
        if (lastConnected != null) result.put("connectedAddress", lastConnected)
        result.put("pendingCount", CarConnectionPrefs.getPending(context).length())
        call.resolve(result)
    }

    @PluginMethod
    fun getPendingSessions(call: PluginCall) {
        val sessions = JSArray()
        val pending = CarConnectionPrefs.getPending(context)
        for (i in 0 until pending.length()) {
            val session = pending.optJSONObject(i) ?: continue
            sessions.put(session)
        }
        val result = JSObject()
        result.put("sessions", sessions)
        call.resolve(result)
    }

    @PluginMethod
    fun clearPendingSessions(call: PluginCall) {
        CarConnectionPrefs.clearPending(context)
        call.resolve()
    }

    @PluginMethod
    fun reverseGeocode(call: PluginCall) {
        val lat = call.getDouble("lat")
        val lng = call.getDouble("lng")
        if (lat == null || lng == null) {
            call.reject("Missing lat/lng")
            return
        }

        geocodeExecutor.execute {
            val result = JSObject()
            try {
                val geocoder = Geocoder(context, Locale.getDefault())
                @Suppress("DEPRECATION")
                val addresses = geocoder.getFromLocation(lat, lng, 1)
                val address = addresses?.firstOrNull()
                if (address != null) {
                    val line = address.getAddressLine(0)
                    val short = listOfNotNull(
                        address.thoroughfare ?: address.featureName,
                        address.locality ?: address.subAdminArea
                    ).distinct().joinToString(", ")
                    result.put("address", if (short.isNotBlank()) short else line)
                    if (line != null) result.put("fullAddress", line)
                }
            } catch (e: Exception) {
                // Emulators / offline devices may not have a geocoder backend.
            }
            call.resolve(result)
        }
    }

    private fun hasBluetoothPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        return getPermissionState("bluetoothConnect") == PermissionState.GRANTED
    }

    override fun handleOnDestroy() {
        geocodeExecutor.shutdown()
        super.handleOnDestroy()
    }
}
