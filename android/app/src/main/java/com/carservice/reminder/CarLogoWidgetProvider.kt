package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews

/** 1x1 widget: brand logo inside a ring colored by the vehicle's overall health. */
class CarLogoWidgetProvider : AppWidgetProvider() {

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
            manager.getAppWidgetIds(ComponentName(context, CarLogoWidgetProvider::class.java))
                .forEach { updateWidget(context, manager, it) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_car_logo)
            val summary = WidgetCommon.readSummary(context)

            if (summary == null) {
                views.setViewVisibility(R.id.widget_content, View.GONE)
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_root, WidgetCommon.dashboardIntent(context))
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)

                val health = summary.optString("health", "good")
                views.setInt(
                    R.id.widget_logo_ring,
                    "setBackgroundResource",
                    WidgetCommon.healthRingRes(health)
                )

                val logo = WidgetCommon.loadBrandLogo(context, summary.optString("brandLogoPath", ""))
                if (logo != null) {
                    views.setImageViewBitmap(R.id.widget_logo, logo)
                    views.setViewVisibility(R.id.widget_logo, View.VISIBLE)
                    views.setViewVisibility(R.id.widget_logo_fallback, View.GONE)
                } else {
                    views.setViewVisibility(R.id.widget_logo, View.GONE)
                    views.setViewVisibility(R.id.widget_logo_fallback, View.VISIBLE)
                }

                views.setContentDescription(R.id.widget_root, summary.optString("healthText", ""))
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetCommon.vehicleIntent(context, summary.optString("vehicleId", ""))
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }
    }
}
