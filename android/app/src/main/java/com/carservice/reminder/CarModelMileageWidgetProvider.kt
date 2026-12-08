package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/** 2x1 widget: the car's make + model and its current mileage. */
class CarModelMileageWidgetProvider : AppWidgetProvider() {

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
            manager.getAppWidgetIds(ComponentName(context, CarModelMileageWidgetProvider::class.java))
                .forEach { updateWidget(context, manager, it) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_car_model_mileage)
            val summary = WidgetCommon.readSummary(context)

            if (summary == null) {
                views.setViewVisibility(R.id.widget_content, View.GONE)
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_root, WidgetCommon.dashboardIntent(context))
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)

                val model = summary.optString("carModel", "")
                    .ifBlank { summary.optString("modelName", "") }
                views.setTextViewText(
                    R.id.widget_model,
                    model.ifBlank { context.getString(R.string.widget_no_vehicle) }
                )
                views.setTextViewText(R.id.widget_mileage_value, summary.optString("odometerText", ""))
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetCommon.vehicleIntent(context, summary.optString("vehicleId", ""))
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }
    }
}
