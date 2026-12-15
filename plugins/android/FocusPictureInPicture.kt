package app.focuspip

import android.app.Activity
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.Locale
import kotlin.math.max

internal class FocusPictureInPicture(private val activity: Activity) {
  private data class Counter(
    val id: String,
    val count: String,
    val addLabel: String,
    val subtractLabel: String,
    val autoDelay: Long,
    val startLabel: String,
    val stopLabel: String,
    val onChange: (String, Int, Boolean) -> Unit,
  )

  private val handler = Handler(Looper.getMainLooper())
  private val counterAction = "${activity.packageName}.FLOATING_TASBIH"
  private var deadline = 0L
  private var counter: Counter? = null
  private var overlay: FrameLayout? = null
  private var label: TextView? = null
  private var receiverRegistered = false
  private var autoRunning = false
  private var autoPending = false
  private val autoTick = object : Runnable {
    override fun run() {
      val current = counter ?: return
      if (!autoRunning || !activity.isInPictureInPictureMode) return
      if (!autoPending) {
        autoPending = true
        current.onChange(current.id, 1, true)
      }
      handler.postDelayed(this, current.autoDelay)
    }
  }
  private val counterReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      val current = counter ?: return
      if (intent.action != counterAction || !activity.isInPictureInPictureMode ||
        intent.getStringExtra("counterId") != current.id) return
      val delta = intent.getIntExtra("delta", 0)
      if (delta == 1 || delta == -1) current.onChange(current.id, delta, false)
      if (delta == 0 && current.autoDelay > 0) {
        autoRunning = !autoRunning
        handler.removeCallbacks(autoTick)
        if (autoRunning) handler.postDelayed(autoTick, current.autoDelay)
        applyParams()
      }
    }
  }

  private val tick = object : Runnable {
    override fun run() {
      if (overlay == null || counter != null) return
      val remaining = max(0L, deadline - System.currentTimeMillis())
      val seconds = (remaining + 999) / 1000
      val hours = seconds / 3600
      label?.text = if (hours > 0) {
        String.format(Locale.ROOT, "%02d:%02d:%02d", hours, (seconds / 60) % 60, seconds % 60)
      } else {
        String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
      }
      if (remaining > 0L) {
        handler.postDelayed(this, minOf(remaining, 250L))
      } else if (activity.isInPictureInPictureMode) {
        activity.finish()
      }
    }
  }

  fun supported() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
    activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  private fun params(): PictureInPictureParams {
    val builder = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9))
    val current = counter
    builder.setActions(if (current == null) emptyList() else buildList {
      add(counterButton(current.id, -1, current.subtractLabel))
      if (current.autoDelay > 0) add(counterButton(current.id, 0, if (autoRunning) current.stopLabel else current.startLabel))
      add(counterButton(current.id, 1, current.addLabel))
    })
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(current == null && deadline > System.currentTimeMillis())
    }
    return builder.build()
  }

  private fun counterButton(id: String, delta: Int, title: String): RemoteAction {
    val icon = Bitmap.createBitmap(48, 48, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(icon)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      strokeWidth = 4f
      strokeCap = Paint.Cap.ROUND
    }
    when {
      delta < 0 -> canvas.drawLine(12f, 24f, 36f, 24f, paint)
      delta > 0 -> {
        canvas.drawLine(12f, 24f, 36f, 24f, paint)
        canvas.drawLine(24f, 12f, 24f, 36f, paint)
      }
      autoRunning -> canvas.drawRect(14f, 14f, 34f, 34f, paint)
      else -> canvas.drawPath(Path().apply {
        moveTo(16f, 11f)
        lineTo(36f, 24f)
        lineTo(16f, 37f)
        close()
      }, paint)
    }

    val action = Intent(counterAction).setPackage(activity.packageName)
      .putExtra("counterId", id).putExtra("delta", delta)
    val pending = PendingIntent.getBroadcast(activity, delta + 1, action,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    return RemoteAction(Icon.createWithBitmap(icon), title, title, pending)
  }

  private fun applyParams() {
    if (!supported()) return
    try {
      activity.setPictureInPictureParams(params())
    } catch (_: IllegalStateException) {
      // The activity can be stopping while the timer state is being persisted.
    }
  }

  fun setDeadline(value: Long) {
    deadline = value
    if (counter != null) return
    applyParams()
    handler.removeCallbacks(tick)
    if (overlay != null) tick.run()
  }

  fun onUserLeave() {
    if (!supported() || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ||
      deadline <= System.currentTimeMillis() || activity.isInPictureInPictureMode || counter != null) return
    try {
      activity.enterPictureInPictureMode(params())
    } catch (_: IllegalStateException) {
      // The system can decline PiP during an activity transition.
    }
  }

  fun enterCounter(
    id: String, count: String, add: String, subtract: String,
    autoDelay: Long, startLabel: String, stopLabel: String, startAuto: Boolean,
    onChange: (String, Int, Boolean) -> Unit,
  ): Boolean {
    if (!supported() || activity.isInPictureInPictureMode) return false
    autoRunning = startAuto && autoDelay > 0
    counter = Counter(id, count, add, subtract, autoDelay, startLabel, stopLabel, onChange)
    val entered = try {
      activity.enterPictureInPictureMode(params())
    } catch (_: IllegalStateException) {
      false
    } catch (_: SecurityException) {
      false
    }
    if (!entered) {
      counter = null
      autoRunning = false
      applyParams()
    }
    return entered
  }

  fun updateCounter(id: String, count: String) {
    val current = counter ?: return
    if (current.id != id) return
    counter = current.copy(count = count)
    label?.text = count
  }

  fun acknowledgeAutoCount(id: String) {
    if (counter?.id == id) autoPending = false
  }

  fun onModeChanged(active: Boolean) {
    dispose()
    if (!active) {
      counter = null
      autoRunning = false
      applyParams()
      return
    }
    if (!supported()) return
    val frame = FrameLayout(activity).apply { setBackgroundColor(Color.rgb(12, 27, 52)) }
    val text = TextView(activity).apply {
      gravity = Gravity.CENTER
      setTextColor(Color.rgb(229, 240, 255))
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
      setSingleLine(true)
      setAutoSizeTextTypeUniformWithConfiguration(14, 42, 1, TypedValue.COMPLEX_UNIT_SP)
    }
    frame.addView(text, FrameLayout.LayoutParams(-1, -1))
    activity.addContentView(frame, ViewGroup.LayoutParams(-1, -1))
    overlay = frame
    label = text
    val current = counter
    if (current == null) {
      tick.run()
    } else {
      text.text = current.count
      ContextCompat.registerReceiver(activity, counterReceiver, IntentFilter(counterAction), ContextCompat.RECEIVER_NOT_EXPORTED)
      receiverRegistered = true
      if (autoRunning) handler.postDelayed(autoTick, current.autoDelay)
    }
  }

  fun dispose() {
    handler.removeCallbacks(tick)
    handler.removeCallbacks(autoTick)
    autoPending = false
    if (receiverRegistered) {
      activity.unregisterReceiver(counterReceiver)
      receiverRegistered = false
    }
    overlay?.let { (it.parent as? ViewGroup)?.removeView(it) }
    overlay = null
    label = null
  }
}

internal class FocusPipModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = "FocusPip"

  @ReactMethod
  fun syncDeadline(deadline: Double) {
    val activity = context.currentActivity as? MainActivity ?: return
    activity.runOnUiThread { activity.focusPip.setDeadline(deadline.toLong()) }
  }

  @ReactMethod
  fun canFloatCounter(promise: Promise) {
    val activity = context.currentActivity as? MainActivity
    promise.resolve(activity?.focusPip?.supported() == true)
  }

  @ReactMethod
  fun floatCounter(id: String, count: String, add: String, subtract: String, promise: Promise) {
    enterCounter(id, count, add, subtract, 0, "", "", false, promise)
  }

  @ReactMethod
  fun floatAutomaticCounter(
    id: String, count: String, add: String, subtract: String,
    delay: Double, startLabel: String, stopLabel: String, startAuto: Boolean, promise: Promise,
  ) {
    enterCounter(id, count, add, subtract, delay.toLong().coerceIn(0L, Int.MAX_VALUE.toLong()),
      startLabel, stopLabel, startAuto, promise)
  }

  private fun enterCounter(
    id: String, count: String, add: String, subtract: String,
    delay: Long, startLabel: String, stopLabel: String, startAuto: Boolean, promise: Promise,
  ) {
    val activity = context.currentActivity as? MainActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    activity.runOnUiThread {
      promise.resolve(activity.focusPip.enterCounter(id, count, add, subtract, delay, startLabel, stopLabel, startAuto) { counterId, delta, automatic ->
        if (context.hasActiveReactInstance()) {
          val event = Arguments.createMap().apply {
            putString("id", counterId)
            putInt("delta", delta)
            putBoolean("automatic", automatic)
          }
          context.emitDeviceEvent("floatingTasbihChange", event)
        }
      })
    }
  }

  @ReactMethod
  fun syncFloatingCounter(id: String, count: String) {
    val activity = context.currentActivity as? MainActivity ?: return
    activity.runOnUiThread { activity.focusPip.updateCounter(id, count) }
  }

  @ReactMethod
  fun acknowledgeFloatingAutoCount(id: String) {
    val activity = context.currentActivity as? MainActivity ?: return
    activity.runOnUiThread { activity.focusPip.acknowledgeAutoCount(id) }
  }
}

internal class FocusPipPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(FocusPipModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
