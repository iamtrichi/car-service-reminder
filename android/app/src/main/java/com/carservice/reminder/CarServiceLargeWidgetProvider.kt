package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/** Fixed 3x3 large service dashboard. */
class CarServiceLargeWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach {
            CarServiceWidgetRenderer.updateWidget(
                context, appWidgetManager, it, CarServiceWidgetRenderer.WidgetSize.LARGE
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
            context, appWidgetManager, appWidgetId, CarServiceWidgetRenderer.WidgetSize.LARGE
        )
    }

    companion object {
        fun updateAll(context: Context) = CarServiceWidgetRenderer.updateAll(
            context, CarServiceLargeWidgetProvider::class.java,
            CarServiceWidgetRenderer.WidgetSize.LARGE
        )
    }
}
