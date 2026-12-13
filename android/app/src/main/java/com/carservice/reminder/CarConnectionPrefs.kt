package com.carservice.reminder

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Shared storage for the car-connection / trip tracking feature.
 *
 * Kept in a dedicated SharedPreferences file so the manifest-declared
 * [CarConnectReceiver] and the [MileageTrackingService] can read the same
 * enabled flag and address→vehicle mapping without the Capacitor bridge being
 * alive (the app process may be in the background or killed).
 */
object CarConnectionPrefs {
    private const val FILE = "car_connection_prefs"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_MAPPINGS = "mappings"
    private const val KEY_PENDING = "pending_sessions"
    private const val KEY_LAST_CONNECTED = "last_connected"

    private fun prefs(context: Context) =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun getMappings(context: Context): Map<String, String> {
        val raw = prefs(context).getString(KEY_MAPPINGS, null) ?: return emptyMap()
        return try {
            val obj = JSONObject(raw)
            val map = mutableMapOf<String, String>()
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                map[key] = obj.getString(key)
            }
            map
        } catch (e: Exception) {
            emptyMap()
        }
    }

    fun setMappings(context: Context, map: Map<String, String>) {
        val obj = JSONObject()
        map.forEach { (key, value) -> obj.put(key, value) }
        prefs(context).edit().putString(KEY_MAPPINGS, obj.toString()).apply()
    }

    fun vehicleForAddress(context: Context, address: String): String? =
        getMappings(context)[address.uppercase()]

    fun getLastConnected(context: Context): String? =
        prefs(context).getString(KEY_LAST_CONNECTED, null)

    fun setLastConnected(context: Context, address: String?) {
        val editor = prefs(context).edit()
        if (address == null) editor.remove(KEY_LAST_CONNECTED) else editor.putString(KEY_LAST_CONNECTED, address)
        editor.apply()
    }

    fun getPending(context: Context): JSONArray {
        val raw = prefs(context).getString(KEY_PENDING, null) ?: return JSONArray()
        return try {
            JSONArray(raw)
        } catch (e: Exception) {
            JSONArray()
        }
    }

    fun addPendingSession(context: Context, session: JSONObject) {
        val array = getPending(context)
        array.put(session)
        prefs(context).edit().putString(KEY_PENDING, array.toString()).apply()
    }

    fun clearPending(context: Context) {
        prefs(context).edit().remove(KEY_PENDING).apply()
    }
}
