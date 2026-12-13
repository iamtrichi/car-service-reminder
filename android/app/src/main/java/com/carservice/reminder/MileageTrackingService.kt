package com.carservice.reminder

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import org.json.JSONObject

/**
 * Foreground service that records the GPS distance driven while the phone is
 * connected to the user's car (Bluetooth ACL). When the car disconnects, the
 * accumulated distance + last known position are stored as a pending session;
 * the web layer later turns them into a "needs review" trip.
 *
 * GPS is only requested while connected; when idle the only cost is the
 * manifest receiver.
 */
class MileageTrackingService : Service() {

    private var fusedClient: FusedLocationProviderClient? = null
    private var vehicleId: String? = null
    private var deviceAddress: String? = null
    private var startedAt: Long = 0L
    private var distanceMeters: Double = 0.0
    private var lastLocation: Location? = null
    private var endLat: Double? = null
    private var endLng: Double? = null
    private var tracking = false

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val location = result.lastLocation ?: return
            if (location.accuracy > 50f) return

            val previous = lastLocation
            if (previous == null) {
                lastLocation = location
                endLat = location.latitude
                endLng = location.longitude
                return
            }

            val delta = previous.distanceTo(location).toDouble()
            if (delta < 15.0) return // stationary / jitter
            if (delta > 5000.0) return // GPS glitch

            distanceMeters += delta
            lastLocation = location
            endLat = location.latitude
            endLng = location.longitude
        }
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        createChannel()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                vehicleId = intent.getStringExtra(EXTRA_VEHICLE_ID)
                deviceAddress = intent.getStringExtra(EXTRA_ADDRESS)
                startTracking()
            }
            ACTION_STOP -> finishTrip()
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        if (tracking) {
            tracking = false
            try {
                fusedClient?.removeLocationUpdates(locationCallback)
            } catch (_: Exception) {
            }
            persistSession()
        }
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun startTracking() {
        if (tracking) return
        if (vehicleId.isNullOrBlank()) {
            stopSelf()
            return
        }

        val fineGranted = ContextCompat.checkSelfPermission(
            this, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this, Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!fineGranted && !coarseGranted) {
            stopSelf()
            return
        }

        startForegroundCompat()

        startedAt = System.currentTimeMillis()
        distanceMeters = 0.0
        lastLocation = null
        endLat = null
        endLng = null
        tracking = true

        val request = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000L)
            .setMinUpdateDistanceMeters(10f)
            .build()

        try {
            fusedClient?.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
        } catch (e: SecurityException) {
            tracking = false
            stopSelf()
        }
    }

    /** Called on disconnect: store the pending session, drop the notification, stop. */
    fun finishTrip() {
        if (tracking) {
            tracking = false
            try {
                fusedClient?.removeLocationUpdates(locationCallback)
            } catch (_: Exception) {
            }
            persistSession()
        }
        stopForegroundCompat()
        stopSelf()
    }

    private fun persistSession() {
        val vId = vehicleId ?: return
        val lat = endLat ?: return
        val lng = endLng ?: return
        val session = JSONObject()
        session.put("vehicleId", vId)
        session.put("startedAt", startedAt)
        session.put("endedAt", System.currentTimeMillis())
        session.put("distanceMeters", distanceMeters)
        session.put("endLat", lat)
        session.put("endLng", lng)
        CarConnectionPrefs.addPendingSession(this, session)
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Trip tracking",
                NotificationManager.IMPORTANCE_LOW
            )
            channel.description = "Records GPS distance while connected to your car"
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): android.app.Notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Trip tracking")
            .setContentText("Recording distance while connected to your car")
            .setSmallIcon(R.drawable.ic_stat_icon)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

    private fun startForegroundCompat() {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
    }

    companion object {
        const val ACTION_START = "com.carservice.reminder.trip.START"
        const val ACTION_STOP = "com.carservice.reminder.trip.STOP"
        const val EXTRA_VEHICLE_ID = "vehicleId"
        const val EXTRA_ADDRESS = "address"

        private const val CHANNEL_ID = "car_trip_tracking"
        private const val NOTIFICATION_ID = 7311

        @Volatile
        private var instance: MileageTrackingService? = null

        fun start(context: Context, vehicleId: String, address: String) {
            val intent = Intent(context, MileageTrackingService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_VEHICLE_ID, vehicleId)
                putExtra(EXTRA_ADDRESS, address)
            }
            try {
                ContextCompat.startForegroundService(context, intent)
            } catch (e: Exception) {
                android.util.Log.w("MileageTrackingService", "Unable to start tracking", e)
            }
        }

        fun stop(context: Context, vehicleId: String, address: String) {
            val running = instance
            if (running != null) {
                running.finishTrip()
            } else {
                try {
                    context.stopService(Intent(context, MileageTrackingService::class.java))
                } catch (_: Exception) {
                }
            }
        }
    }
}
