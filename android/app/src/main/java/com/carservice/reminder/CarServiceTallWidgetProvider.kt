package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/**
 * Tall service dashboard, vertically resizable between 4x3 and 4x4.
 * Always uses the full icon (large_tall) layout, so the content is identical at
 * both heights.
 */
class CarServiceTallWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        appWidgetIds.forEach {
            CarServiceWidgetRenderer.updateWidget(
                context, appWidgetManager, it, CarServiceWidgetRenderer.WidgetSize.LARGE_TALL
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
            context, appWidgetManager, appWidgetId, CarServiceWidgetRenderer.WidgetSize.LARGE_TALL
        )
    }

    companion object {
        fun updateAll(context: Context) = CarServiceWidgetRenderer.updateAll(
            context, CarServiceTallWidgetProvider::class.java,
            CarServiceWidgetRenderer.WidgetSize.LARGE_TALL
        )
    }
}
