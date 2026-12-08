package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/** Wide (3x2 / 4x2) resizable service dashboard. */
class CarServiceMediumWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach {
            CarServiceWidgetRenderer.updateWidget(
                context, appWidgetManager, it, CarServiceWidgetRenderer.WidgetSize.MEDIUM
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
            context, appWidgetManager, appWidgetId, CarServiceWidgetRenderer.WidgetSize.MEDIUM
        )
    }

    companion object {
        fun updateAll(context: Context) = CarServiceWidgetRenderer.updateAll(
            context, CarServiceMediumWidgetProvider::class.java,
            CarServiceWidgetRenderer.WidgetSize.MEDIUM
        )
    }
}
