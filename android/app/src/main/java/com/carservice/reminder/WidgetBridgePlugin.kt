package com.carservice.reminder

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridgePlugin : Plugin() {

    @PluginMethod
    fun reloadWidget(call: PluginCall) {
        WidgetUpdater.updateAll(context)
        call.resolve()
    }
}
