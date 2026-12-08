package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** 2x2 widget: brand logo, brand/model, mileage and this month's expenses. */
class CarOverviewWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
    }

    companion object {
        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            manager.getAppWidgetIds(ComponentName(context, CarOverviewWidgetProvider::class.java))
                .forEach { updateWidget(context, manager, it) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_car_overview)
            val summary = WidgetCommon.readSummary(context)

            if (summary == null) {
                views.setViewVisibility(R.id.widget_content, View.GONE)
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_root, WidgetCommon.dashboardIntent(context))
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)

                val labels = summary.optJSONObject("labels") ?: JSONObject()
                views.setTextViewText(R.id.widget_brand, summary.optString("brandName", ""))
                views.setTextViewText(R.id.widget_model, summary.optString("modelName", ""))

                val health = summary.optString("health", "good")
                val (healthDot, healthColor) = when (health) {
                    "poor" -> R.drawable.widget_status_overdue to R.color.widget_status_overdue
                    "fair" -> R.drawable.widget_status_warning to R.color.widget_status_warning
                    else -> R.drawable.widget_status_ok to R.color.widget_status_ok
                }
                views.setInt(R.id.widget_health_dot, "setImageResource", healthDot)
                views.setTextViewText(R.id.widget_health_text, summary.optString("healthText", ""))
                views.setTextColor(R.id.widget_health_text, context.getColor(healthColor))
                views.setViewVisibility(R.id.widget_health_row, View.VISIBLE)

                views.setTextViewText(
                    R.id.widget_mileage_label,
                    labels.optString("mileage", "")
                )
                views.setTextViewText(R.id.widget_mileage_value, summary.optString("odometerText", ""))
                views.setTextViewText(
                    R.id.widget_month_label,
                    labels.optString("thisMonth", "")
                )
                views.setTextViewText(R.id.widget_expenses, summary.optString("expensesMonthText", ""))

                val logo = WidgetCommon.loadBrandLogo(context, summary.optString("brandLogoPath", ""))
                if (logo != null) {
                    views.setImageViewBitmap(R.id.widget_logo, logo)
                    views.setViewVisibility(R.id.widget_logo, View.VISIBLE)
                    views.setViewVisibility(R.id.widget_logo_fallback, View.GONE)
                } else {
                    views.setViewVisibility(R.id.widget_logo, View.GONE)
                    views.setViewVisibility(R.id.widget_logo_fallback, View.VISIBLE)
                }

                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetCommon.vehicleIntent(context, summary.optString("vehicleId", ""))
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }
    }
}
