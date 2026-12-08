package com.carservice.reminder

import android.content.Context

/** Refreshes every widget provider from the latest published summary. */
object WidgetUpdater {
    fun updateAll(context: Context) {
        CarServiceCompactWidgetProvider.updateAll(context)
        CarServiceMediumWidgetProvider.updateAll(context)
        CarServiceLargeWidgetProvider.updateAll(context)
        CarServiceTallWidgetProvider.updateAll(context)
        CarLogoWidgetProvider.updateAll(context)
        CarModelMileageWidgetProvider.updateAll(context)
        CarOverviewWidgetProvider.updateAll(context)
        CarFuelConsumptionWidgetProvider.updateAll(context)
        CarExpensesMonthWidgetProvider.updateAll(context)
    }
}
