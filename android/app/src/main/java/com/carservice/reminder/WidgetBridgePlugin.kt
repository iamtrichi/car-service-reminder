package com.carservice.reminder

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridgePlugin : Plugin() {

    /** Maps a stable provider key shared with the web layer to its receiver class. */
    private val providers: Map<String, Class<*>> = mapOf(
        "service_compact" to CarServiceCompactWidgetProvider::class.java,
        "service_medium" to CarServiceMediumWidgetProvider::class.java,
        "service_large" to CarServiceLargeWidgetProvider::class.java,
        "service_tall" to CarServiceTallWidgetProvider::class.java,
        "overview" to CarOverviewWidgetProvider::class.java,
        "model_mileage" to CarModelMileageWidgetProvider::class.java,
        "logo" to CarLogoWidgetProvider::class.java,
        "fuel" to CarFuelConsumptionWidgetProvider::class.java,
        "expenses" to CarExpensesMonthWidgetProvider::class.java
    )

    @PluginMethod
    fun reloadWidget(call: PluginCall) {
        WidgetUpdater.updateAll(context)
        call.resolve()
    }

    /**
     * Reports which widgets are actually present on the home screen.
     * `counts` holds the number of live instances per provider key (0 when none),
     * so multiple instances of the same widget are supported.
     */
    @PluginMethod
    fun getWidgetStatus(call: PluginCall) {
        try {
            val manager = AppWidgetManager.getInstance(context)
            val counts = JSObject()
            providers.forEach { (key, cls) ->
                counts.put(
                    key,
                    manager.getAppWidgetIds(ComponentName(context, cls)).size
                )
            }
            val result = JSObject()
            result.put("supported", isPinSupported(manager))
            result.put("counts", counts)
            call.resolve(result)
        } catch (e: Exception) {
            call.reject("Failed to read widget status", e)
        }
    }

    /**
     * Asks the launcher to pin the requested widget. `requested` only means the
     * request was dispatched - the web layer must re-check getWidgetStatus to
     * confirm the widget was actually placed.
     */
    @PluginMethod
    fun requestPinWidget(call: PluginCall) {
        val key = call.getString("provider")
        if (key.isNullOrBlank()) {
            call.reject("Missing widget provider key")
            return
        }
        val cls = providers[key]
        if (cls == null) {
            call.reject("Unknown widget provider: $key")
            return
        }
        val activity = activity
        if (activity == null) {
            call.reject("No activity available")
            return
        }

        activity.runOnUiThread {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val supported = isPinSupported(manager)
                var requested = false
                if (supported) {
                    requested = manager.requestPinAppWidget(
                        ComponentName(context, cls),
                        null,
                        null
                    )
                }
                val result = JSObject()
                result.put("requested", requested)
                result.put("supported", supported)
                call.resolve(result)
            } catch (e: Exception) {
                call.reject("Failed to request widget pin", e)
            }
        }
    }

    private fun isPinSupported(manager: AppWidgetManager): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            manager.isRequestPinAppWidgetSupported
    }
}
