package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/** Fixed 2x2 compact service dashboard. */
class CarServiceCompactWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach {
            CarServiceWidgetRenderer.updateWidget(
                context, appWidgetManager, it, CarServiceWidgetRenderer.WidgetSize.SMALL
            )
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        CarServiceWidgetRenderer.updateWidget(
            context, appWidgetManager, appWidgetId, CarServiceWidgetRenderer.WidgetSize.SMALL
        )
    }

    companion object {
        fun updateAll(context: Context) = CarServiceWidgetRenderer.updateAll(
            context, CarServiceCompactWidgetProvider::class.java,
            CarServiceWidgetRenderer.WidgetSize.SMALL
        )
    }
}
