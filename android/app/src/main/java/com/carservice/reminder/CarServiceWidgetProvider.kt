package com.carservice.reminder

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Collections

/**
 * Responsive home-screen widget (2x2 / 4x2 / 4x4) showing the app's
 * `widget_summary` (written by the React layer via @capacitor/preferences,
 * which stores under the "CapacitorStorage" SharedPreferences file).
 *
 * The layout is selected from the widget's current min width/height options so
 * the same provider renders a compact, medium or full dashboard as the user
 * resizes it. All text (labels, names, statuses, currency, dates) is pre-formatted
 * and localized by the JS layer.
 */
class CarServiceWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach { id ->
            updateWidget(context, appWidgetManager, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: android.os.Bundle
    ) {
        updateWidget(context, appWidgetManager, appWidgetId)
    }

    enum class WidgetSize { SMALL, MEDIUM, LARGE }

    companion object {
        private const val TAG = "CarWidget"
        private const val PREFERENCES_FILE = "CapacitorStorage"
        private const val SUMMARY_KEY = "widget_summary"

        // Distinct request codes so the click targets don't collide.
        private const val RC_ROOT = 0
        private const val RC_ADD_SERVICE = 1
        private const val RC_LOG_FUEL = 2
        private const val RC_EXPENSES = 3

        private const val PHOTO_SIZE_PX = 200

        private val downloading: MutableSet<String> =
            Collections.synchronizedSet(HashSet<String>())

        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, CarServiceWidgetProvider::class.java)
            )
            ids.forEach { id -> updateWidget(context, manager, id) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val size = resolveSize(manager, appWidgetId)
            val layoutRes = when (size) {
                WidgetSize.SMALL -> R.layout.widget_car_service_small
                WidgetSize.MEDIUM -> R.layout.widget_car_service_medium
                WidgetSize.LARGE -> R.layout.widget_car_service_large
            }
            val views = RemoteViews(context.packageName, layoutRes)
            views.setOnClickPendingIntent(R.id.widget_root, dashboardIntent(context))

            val summary = readSummary(context)
            if (summary == null) {
                renderEmpty(views)
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)
                val labels = summary.optJSONObject("labels") ?: JSONObject()
                renderHeader(context, views, summary, labels, size)
                when (size) {
                    WidgetSize.SMALL -> renderSmall(context, views, summary, labels)
                    WidgetSize.MEDIUM -> renderMedium(context, views, summary, labels)
                    WidgetSize.LARGE -> renderLarge(context, views, summary, labels)
                }
            }

            manager.updateAppWidget(appWidgetId, views)
        }

        private fun resolveSize(manager: AppWidgetManager, appWidgetId: Int): WidgetSize {
            val options = manager.getAppWidgetOptions(appWidgetId)
            val minWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            val minHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
            if (minWidth <= 0 && minHeight <= 0) return WidgetSize.MEDIUM
            return when {
                minWidth in 1..179 -> WidgetSize.SMALL
                minHeight in 1..179 -> WidgetSize.MEDIUM
                else -> WidgetSize.LARGE
            }
        }

        // ---- Intents -----------------------------------------------------

        private fun dashboardIntent(context: Context): PendingIntent {
            val intent = Intent(context, MainActivity::class.java).apply {
                action = Intent.ACTION_MAIN
                addCategory(Intent.CATEGORY_LAUNCHER)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            return PendingIntent.getActivity(
                context,
                RC_ROOT,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun deepLinkIntent(
            context: Context,
            vehicleId: String,
            tab: String,
            requestCode: Int
        ): PendingIntent {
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
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun bindActions(context: Context, views: RemoteViews, vehicleId: String) {
            if (vehicleId.isBlank()) return
            views.setOnClickPendingIntent(
                R.id.widget_next_block,
                deepLinkIntent(context, vehicleId, "intervals", RC_ADD_SERVICE)
            )
            views.setOnClickPendingIntent(
                R.id.widget_fuel_block,
                deepLinkIntent(context, vehicleId, "fuel", RC_LOG_FUEL)
            )
            views.setOnClickPendingIntent(
                R.id.widget_expenses_block,
                deepLinkIntent(context, vehicleId, "expenses", RC_EXPENSES)
            )
        }

        // ---- Data --------------------------------------------------------

        private fun readSummary(context: Context): JSONObject? {
            return try {
                val prefs = context.getSharedPreferences(PREFERENCES_FILE, Context.MODE_PRIVATE)
                val raw = prefs.getString(SUMMARY_KEY, null) ?: return null
                if (raw.isBlank()) return null
                JSONObject(raw)
            } catch (e: Exception) {
                null
            }
        }

        private fun lbl(labels: JSONObject, key: String): String = labels.optString(key, "")

        // ---- Header (shared by all sizes) --------------------------------

        private fun renderHeader(
            context: Context,
            views: RemoteViews,
            summary: JSONObject,
            labels: JSONObject,
            size: WidgetSize
        ) {
            val carName = summary.optString("carName", "")
                .ifBlank { context.getString(R.string.widget_no_vehicle) }
            views.setTextViewText(R.id.widget_car_name, carName)

            val carModel = summary.optString("carModel", "")
            if (size != WidgetSize.SMALL && carModel.isNotBlank() && carModel != carName) {
                views.setTextViewText(R.id.widget_car_model, carModel)
                views.setViewVisibility(R.id.widget_car_model, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_car_model, View.GONE)
            }

            views.setTextViewText(R.id.widget_odometer, summary.optString("odometerText", ""))
            views.setViewVisibility(R.id.widget_odometer, View.VISIBLE)

            // Overall health (3-state ring + localized label)
            val health = summary.optString("health", "good")
            val (ringRes, colorRes) = when (health) {
                "poor" -> R.drawable.widget_health_poor to R.color.widget_status_overdue
                "fair" -> R.drawable.widget_health_fair to R.color.widget_status_warning
                else -> R.drawable.widget_health_good to R.color.widget_status_ok
            }
            views.setInt(R.id.widget_health_ring, "setImageResource", ringRes)
            views.setViewVisibility(R.id.widget_health_ring, View.VISIBLE)
            views.setTextViewText(
                R.id.widget_health_label,
                summary.optString("healthText", "")
            )
            views.setTextColor(
                R.id.widget_health_label,
                ContextCompat.getColor(context, colorRes)
            )
            views.setViewVisibility(R.id.widget_health_label, View.VISIBLE)
            views.setTextViewText(R.id.widget_health_caption, lbl(labels, "health"))
            views.setViewVisibility(
                R.id.widget_health_caption,
                if (size == WidgetSize.SMALL) View.GONE else View.VISIBLE
            )

            // Vehicle photo (cached) or fallback icon
            val url = summary.optString("vehicleImageUrl", "")
            val bitmap = if (url.isNotBlank()) loadCachedPhoto(context, url) else null
            if (bitmap != null) {
                views.setImageViewBitmap(R.id.widget_photo, bitmap)
                views.setViewVisibility(R.id.widget_photo, View.VISIBLE)
                views.setViewVisibility(R.id.widget_photo_fallback, View.GONE)
            } else {
                views.setViewVisibility(R.id.widget_photo, View.GONE)
                views.setViewVisibility(R.id.widget_photo_fallback, View.VISIBLE)
                if (url.isNotBlank()) ensurePhoto(context, url)
            }
        }

        // ---- Size-specific bodies ----------------------------------------

        private fun renderSmall(
            context: Context,
            views: RemoteViews,
            summary: JSONObject,
            labels: JSONObject
        ) {
            val items = summary.optJSONArray("maintenance")
            val first = items?.optJSONObject(0)
            if (first != null) {
                views.setTextViewText(R.id.widget_next_title, first.optString("title", ""))
                views.setTextViewText(R.id.widget_next_remaining, first.optString("remainingText", ""))
            } else {
                views.setTextViewText(R.id.widget_next_title, summary.optString("reminderLine", ""))
                views.setTextViewText(R.id.widget_next_remaining, "")
            }

            views.setTextViewText(R.id.widget_fuel_label, lbl(labels, "fuelThisMonth"))
            views.setTextViewText(R.id.widget_fuel_value, summary.optString("fuelMonthText", ""))
            views.setTextViewText(R.id.widget_expenses_label, lbl(labels, "totalExpenses"))
            views.setTextViewText(R.id.widget_expenses_value, summary.optString("expensesMonthText", ""))

            bindActions(context, views, summary.optString("vehicleId", ""))
        }

        private fun renderMedium(
            context: Context,
            views: RemoteViews,
            summary: JSONObject,
            labels: JSONObject
        ) {
            val items = summary.optJSONArray("maintenance")
            val first = items?.optJSONObject(0)
            views.setTextViewText(R.id.widget_next_label, lbl(labels, "nextService"))
            if (first != null) {
                views.setTextViewText(R.id.widget_next_value, first.optString("title", ""))
                views.setTextViewText(R.id.widget_next_remaining, first.optString("remainingText", ""))
            } else {
                views.setTextViewText(R.id.widget_next_value, summary.optString("reminderLine", ""))
                views.setTextViewText(R.id.widget_next_remaining, "")
            }

            views.setTextViewText(R.id.widget_fuel_label, lbl(labels, "fuelThisMonth"))
            views.setTextViewText(R.id.widget_fuel_value, summary.optString("fuelMonthText", ""))
            views.setTextViewText(R.id.widget_expenses_label, lbl(labels, "totalExpenses"))
            views.setTextViewText(R.id.widget_expenses_value, summary.optString("expensesMonthText", ""))

            bindActions(context, views, summary.optString("vehicleId", ""))
        }

        private fun renderLarge(
            context: Context,
            views: RemoteViews,
            summary: JSONObject,
            labels: JSONObject
        ) {
            val items = summary.optJSONArray("maintenance")
            if (items == null || items.length() == 0) {
                views.setTextViewText(R.id.widget_maint_1_title, summary.optString("reminderLine", ""))
                views.setViewVisibility(R.id.widget_maint_1_dot, View.GONE)
                views.setViewVisibility(R.id.widget_maint_1_remaining, View.GONE)
                views.setViewVisibility(R.id.widget_maint_1_progress, View.GONE)
                views.setViewVisibility(R.id.widget_maint_1_lastnext, View.GONE)
                views.setViewVisibility(R.id.widget_maint_2, View.GONE)
            } else {
                bindMaintenanceItem(views, items.optJSONObject(0), 1)
                if (items.length() > 1) {
                    views.setViewVisibility(R.id.widget_maint_2, View.VISIBLE)
                    bindMaintenanceItem(views, items.optJSONObject(1), 2)
                } else {
                    views.setViewVisibility(R.id.widget_maint_2, View.GONE)
                }
            }

            // Fuel summary
            views.setTextViewText(R.id.widget_fuel_label, lbl(labels, "fuelThisMonth"))
            views.setTextViewText(R.id.widget_fuel_value, summary.optString("fuelMonthText", ""))
            val fuelDetail = summary.optString("fuelDetailText", "")
            views.setTextViewText(R.id.widget_fuel_detail, fuelDetail)
            views.setViewVisibility(
                R.id.widget_fuel_detail,
                if (fuelDetail.isBlank()) View.GONE else View.VISIBLE
            )
            val fuelConsumption = summary.optString("fuelConsumptionText", "")
            views.setTextViewText(R.id.widget_fuel_consumption, fuelConsumption)
            views.setViewVisibility(
                R.id.widget_fuel_consumption,
                if (fuelConsumption.isBlank()) View.GONE else View.VISIBLE
            )

            // Expenses summary
            views.setTextViewText(R.id.widget_expenses_label, lbl(labels, "totalExpenses"))
            views.setTextViewText(R.id.widget_expenses_value, summary.optString("expensesMonthText", ""))
            views.setTextViewText(
                R.id.widget_expenses_maint,
                "${lbl(labels, "maintenance")}: ${summary.optString("maintenanceExpensesText", "")}"
            )
            views.setTextViewText(
                R.id.widget_expenses_other,
                "${lbl(labels, "other")}: ${summary.optString("otherExpensesText", "")}"
            )

            // Actions
            val vehicleId = summary.optString("vehicleId", "")
            views.setTextViewText(R.id.widget_add_service, lbl(labels, "addService"))
            views.setTextViewText(R.id.widget_log_fuel, lbl(labels, "logFuel"))
            views.setTextViewText(R.id.widget_expenses_action, lbl(labels, "expensesAction"))
            if (vehicleId.isNotBlank()) {
                views.setOnClickPendingIntent(
                    R.id.widget_add_service,
                    deepLinkIntent(context, vehicleId, "intervals", RC_ADD_SERVICE)
                )
                views.setOnClickPendingIntent(
                    R.id.widget_log_fuel,
                    deepLinkIntent(context, vehicleId, "fuel", RC_LOG_FUEL)
                )
                views.setOnClickPendingIntent(
                    R.id.widget_expenses_action,
                    deepLinkIntent(context, vehicleId, "expenses", RC_EXPENSES)
                )
                views.setViewVisibility(R.id.widget_actions_row, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_actions_row, View.GONE)
            }
        }

        private fun bindMaintenanceItem(views: RemoteViews, item: JSONObject?, index: Int) {
            if (item == null) return
            val dotRes = when (item.optString("status", "ok")) {
                "overdue" -> R.drawable.widget_status_overdue
                "warning" -> R.drawable.widget_status_warning
                else -> R.drawable.widget_status_ok
            }
            val percent = item.optInt("percentRemaining", -1)
            val last = item.optString("lastText", "")
            val next = item.optString("nextDueText", "")
            val lastNext = listOf(last, next)
                .filter { it.isNotBlank() }
                .joinToString("   ")

            if (index == 1) {
                views.setInt(R.id.widget_maint_1_dot, "setImageResource", dotRes)
                views.setViewVisibility(R.id.widget_maint_1_dot, View.VISIBLE)
                views.setTextViewText(R.id.widget_maint_1_title, item.optString("title", ""))
                views.setTextViewText(R.id.widget_maint_1_remaining, item.optString("remainingText", ""))
                if (percent in 0..100) {
                    views.setProgressBar(R.id.widget_maint_1_progress, 100, percent, false)
                    views.setViewVisibility(R.id.widget_maint_1_progress, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_maint_1_progress, View.GONE)
                }
                views.setTextViewText(R.id.widget_maint_1_lastnext, lastNext)
                views.setViewVisibility(
                    R.id.widget_maint_1_lastnext,
                    if (lastNext.isBlank()) View.GONE else View.VISIBLE
                )
            } else {
                views.setInt(R.id.widget_maint_2_dot, "setImageResource", dotRes)
                views.setViewVisibility(R.id.widget_maint_2_dot, View.VISIBLE)
                views.setTextViewText(R.id.widget_maint_2_title, item.optString("title", ""))
                views.setTextViewText(R.id.widget_maint_2_remaining, item.optString("remainingText", ""))
                if (percent in 0..100) {
                    views.setProgressBar(R.id.widget_maint_2_progress, 100, percent, false)
                    views.setViewVisibility(R.id.widget_maint_2_progress, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_maint_2_progress, View.GONE)
                }
                views.setTextViewText(R.id.widget_maint_2_lastnext, lastNext)
                views.setViewVisibility(
                    R.id.widget_maint_2_lastnext,
                    if (lastNext.isBlank()) View.GONE else View.VISIBLE
                )
            }
        }

        private fun renderEmpty(views: RemoteViews) {
            views.setViewVisibility(R.id.widget_content, View.GONE)
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
        }

        // ---- Vehicle photo cache -----------------------------------------

        private fun photoFile(context: Context, url: String): File =
            File(context.cacheDir, "widget_vehicle_${url.hashCode()}.png")

        private fun loadCachedPhoto(context: Context, url: String): Bitmap? {
            return try {
                val file = photoFile(context, url)
                if (!file.exists()) return null
                BitmapFactory.decodeFile(file.absolutePath)
            } catch (e: Exception) {
                null
            }
        }

        private fun ensurePhoto(context: Context, url: String) {
            val app = context.applicationContext
            if (photoFile(app, url).exists()) return
            if (!downloading.add(url)) return
            Thread {
                try {
                    val bitmap = downloadBitmap(url)
                    if (bitmap != null) {
                        val square = centerCropSquare(bitmap, PHOTO_SIZE_PX)
                        val rounded = roundCorners(square, 28f)
                        val file = photoFile(app, url)
                        FileOutputStream(file).use { out ->
                            rounded.compress(Bitmap.CompressFormat.PNG, 100, out)
                        }
                        Handler(Looper.getMainLooper()).post { updateAllWidgets(app) }
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed to download vehicle photo", e)
                } finally {
                    downloading.remove(url)
                }
            }.start()
        }

        private fun downloadBitmap(url: String): Bitmap? {
            var connection: HttpURLConnection? = null
            return try {
                connection = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 10_000
                    readTimeout = 10_000
                    instanceFollowRedirects = true
                    doInput = true
                }
                connection.connect()
                connection.inputStream.use { input ->
                    val options = BitmapFactory.Options().apply { inSampleSize = 2 }
                    BitmapFactory.decodeStream(input, null, options)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Photo download error", e)
                null
            } finally {
                connection?.disconnect()
            }
        }

        private fun centerCropSquare(source: Bitmap, size: Int): Bitmap {
            val side = minOf(source.width, source.height)
            val x = (source.width - side) / 2
            val y = (source.height - side) / 2
            val cropped = Bitmap.createBitmap(source, x, y, side, side)
            return Bitmap.createScaledBitmap(cropped, size, size, true)
        }

        private fun roundCorners(source: Bitmap, radius: Float): Bitmap {
            val output = Bitmap.createBitmap(
                source.width, source.height, Bitmap.Config.ARGB_8888
            )
            val canvas = Canvas(output)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG)
            val rect = RectF(0f, 0f, source.width.toFloat(), source.height.toFloat())
            val path = Path().apply {
                addRoundRect(rect, radius, radius, Path.Direction.CW)
            }
            canvas.drawARGB(0, 0, 0, 0)
            paint.color = Color.BLACK
            canvas.drawPath(path, paint)
            paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
            canvas.drawBitmap(source, 0f, 0f, paint)
            return output
        }
    }
}
