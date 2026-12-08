package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** 1x1 widget: the primary vehicle's average fuel/charge consumption. */
class CarFuelConsumptionWidgetProvider : AppWidgetProvider() {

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
            manager.getAppWidgetIds(ComponentName(context, CarFuelConsumptionWidgetProvider::class.java))
                .forEach { updateWidget(context, manager, it) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_car_fuel_consumption)
            val summary = WidgetCommon.readSummary(context)

            if (summary == null) {
                views.setViewVisibility(R.id.widget_content, View.GONE)
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_root, WidgetCommon.dashboardIntent(context))
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)

                val labels = summary.optJSONObject("labels") ?: JSONObject()
                val consumption = summary.optString("fuelConsumptionText", "")
                    .ifBlank { labels.optString("noFuelData", "") }
                views.setTextViewText(R.id.widget_value, consumption)
                views.setTextViewText(
                    R.id.widget_label,
                    labels.optString("fuelConsumption", "")
                )
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetCommon.vehicleIntent(
                        context, summary.optString("vehicleId", ""), "fuel"
                    )
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }
    }
}
