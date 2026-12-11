package app.focuspip

import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.Locale
import kotlin.math.max

internal class FocusPictureInPicture(private val activity: Activity) {
  private val handler = Handler(Looper.getMainLooper())
  private var deadline = 0L
  private var overlay: FrameLayout? = null
  private var label: TextView? = null

  private val tick = object : Runnable {
    override fun run() {
      if (overlay == null) return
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

  private fun supported() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
    activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  private fun params(): PictureInPictureParams {
    val builder = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(deadline > System.currentTimeMillis())
    }
    return builder.build()
  }

  fun setDeadline(value: Long) {
    deadline = value
    if (!supported()) return
    try {
      activity.setPictureInPictureParams(params())
    } catch (_: IllegalStateException) {
      // The activity can be stopping while the timer state is being persisted.
    }
    handler.removeCallbacks(tick)
    if (overlay != null) tick.run()
  }

  fun onUserLeave() {
    if (!supported() || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ||
      deadline <= System.currentTimeMillis() || activity.isInPictureInPictureMode) return
    try {
      activity.enterPictureInPictureMode(params())
    } catch (_: IllegalStateException) {
      // The system can decline PiP during an activity transition.
    }
  }

  fun onModeChanged(active: Boolean) {
    dispose()
    if (!active || !supported()) return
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
    tick.run()
  }

  fun dispose() {
    handler.removeCallbacks(tick)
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
}

internal class FocusPipPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(FocusPipModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
