package com.rntempo.app

import android.app.Activity
import android.app.Application
import android.app.Dialog
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import com.facebook.react.bridge.ReactApplicationContext

/** Hides the content in the list of recent apps, and tells JavaScript how long the app was away. */
class AppPrivacyModule(private val context: ReactApplicationContext) :
  NativeAppPrivacySpec(context), Application.ActivityLifecycleCallbacks {

  private val application = context.applicationContext as Application
  private var isHidden = false
  private var leftAt: Long? = null
  private var cover: Dialog? = null

  override fun initialize() {
    super.initialize()
    application.registerActivityLifecycleCallbacks(this)
    current = this
  }

  override fun invalidate() {
    application.unregisterActivityLifecycleCallbacks(this)
    if (current === this) current = null
    super.invalidate()
  }

  override fun setContentHidden(isHidden: Boolean) {
    this.isHidden = isHidden
    context.currentActivity?.let { activity -> activity.runOnUiThread { apply(activity) } }
  }

  /** The list of recent apps is on top, or the app is back. In split screen the app stays in sight. */
  fun onTopChanged(activity: Activity, isTop: Boolean) {
    if (isTop) removeCover() else if (isHidden && !activity.isInMultiWindowMode) showCover(activity)
  }

  // The list of recent apps shows the living window until the app stops, so the cover cannot wait
  // for that. A window of its own lies over dialogs too. It shows what the app shows at start.
  private fun showCover(activity: Activity) {
    if (cover != null || activity.isFinishing) return
    val logo = ImageView(activity).apply { setImageResource(R.drawable.bootsplash_logo) }
    val content = FrameLayout(activity).apply {
      setBackgroundColor(activity.getColor(R.color.bootsplash_background))
      addView(logo, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
    }
    cover = Dialog(activity, android.R.style.Theme_NoTitleBar_Fullscreen).apply {
      setContentView(content)
      window?.apply {
        setWindowAnimations(0)
        setLayout(MATCH_PARENT, MATCH_PARENT)
        addFlags(
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
        )
      }
      show()
    }
  }

  private fun removeCover() {
    cover?.dismiss()
    cover = null
  }

  private fun apply(activity: Activity) {
    if (!isHidden) removeCover()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      activity.setRecentsScreenshotEnabled(!isHidden)
    } else if (isHidden) {
      // Older versions have no other way, so screenshots are off there too.
      activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    } else {
      activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  // A permission question only pauses the activity. Stopping means that the app is out of sight.
  override fun onActivityStopped(activity: Activity) {
    if (activity !is MainActivity || activity.isChangingConfigurations) return
    // elapsedRealtime goes on while the phone sleeps, and changing the date does not move it.
    leftAt = SystemClock.elapsedRealtime()
    emitOnLeave()
  }

  override fun onActivityResumed(activity: Activity) {
    if (activity !is MainActivity) return
    removeCover()
    val left = leftAt ?: return
    leftAt = null
    emitOnReturn((SystemClock.elapsedRealtime() - left).toDouble())
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
    if (activity is MainActivity) apply(activity)
  }

  override fun onActivityStarted(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) {
    if (activity is MainActivity && isHidden) showCover(activity)
  }

  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) {
    if (activity is MainActivity) removeCover()
  }

  companion object {
    /** The running module, for the event that only `MainActivity` hears. */
    var current: AppPrivacyModule? = null
      private set
  }
}
