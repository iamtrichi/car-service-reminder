package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** 1x1 widget: the primary vehicle's total expenses for the current month. */
class CarExpensesMonthWidgetProvider : AppWidgetProvider() {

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
            manager.getAppWidgetIds(ComponentName(context, CarExpensesMonthWidgetProvider::class.java))
                .forEach { updateWidget(context, manager, it) }
        }

        fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
            val views = RemoteViews(context.packageName, R.layout.widget_car_expenses_month)
            val summary = WidgetCommon.readSummary(context)

            if (summary == null) {
                views.setViewVisibility(R.id.widget_content, View.GONE)
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
                views.setOnClickPendingIntent(R.id.widget_root, WidgetCommon.dashboardIntent(context))
            } else {
                views.setViewVisibility(R.id.widget_content, View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, View.GONE)

                val labels = summary.optJSONObject("labels") ?: JSONObject()
                views.setTextViewText(
                    R.id.widget_value,
                    summary.optString("expensesMonthText", "")
                )
                views.setTextViewText(R.id.widget_label, labels.optString("thisMonth", ""))
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetCommon.vehicleIntent(
                        context, summary.optString("vehicleId", ""), "expenses"
                    )
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }
    }
}
