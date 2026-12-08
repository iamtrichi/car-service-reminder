package com.carservice.reminder

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import org.json.JSONObject
import java.util.Collections

/** Shared helpers for the compact companion widgets (1x1, 2x1, 2x2). */
object WidgetCommon {
    private const val PREFERENCES_FILE = "CapacitorStorage"
    private const val SUMMARY_KEY = "widget_summary"

    private const val RC_DASHBOARD = 100
    private const val RC_VEHICLE = 101

    private val logoCache: MutableMap<String, Bitmap?> =
        Collections.synchronizedMap(HashMap<String, Bitmap?>())

    /** Reads the JSON summary published by the React layer (null when empty/missing). */
    fun readSummary(context: Context): JSONObject? {
        return try {
            val prefs = context.getSharedPreferences(PREFERENCES_FILE, Context.MODE_PRIVATE)
            val raw = prefs.getString(SUMMARY_KEY, null) ?: return null
            if (raw.isBlank()) return null
            JSONObject(raw)
        } catch (e: Exception) {
            null
        }
    }

    /** Loads a bundled brand logo ("/thumb/renault.png" -> assets/public/thumb/renault.png). */
    fun loadBrandLogo(context: Context, path: String): Bitmap? {
        if (path.isBlank() || !path.startsWith("/")) return null
        if (logoCache.containsKey(path)) return logoCache[path]
        val bitmap = try {
            context.assets.open("public$path").use { BitmapFactory.decodeStream(it) }
        } catch (e: Exception) {
            null
        }
        logoCache[path] = bitmap
        return bitmap
    }

    fun healthRingRes(health: String): Int = when (health) {
        "poor" -> R.drawable.widget_health_ring_poor
        "fair" -> R.drawable.widget_health_ring_fair
        else -> R.drawable.widget_health_ring_good
    }

    fun dashboardIntent(context: Context): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_MAIN
            addCategory(Intent.CATEGORY_LAUNCHER)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            context,
            RC_DASHBOARD,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun vehicleIntent(
        context: Context,
        vehicleId: String,
        tab: String = "upcoming"
    ): PendingIntent {
        if (vehicleId.isBlank()) return dashboardIntent(context)
        val uri: Uri = Uri.parse("carservice://open").buildUpon()
            .appendQueryParameter("vehicle", vehicleId)
            .appendQueryParameter("tab", tab)
            .build()
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = uri
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            RC_VEHICLE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
