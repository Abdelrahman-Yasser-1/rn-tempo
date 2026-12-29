package com.rntempo.app

import android.app.Activity
import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import com.facebook.common.logging.FLog
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.ReactConstants

/**
 * Changes the launcher icon. Android closes an app whose launcher entry is switched off, so a choice
 * waits until the app is out of sight.
 */
class AppIconModule(private val context: ReactApplicationContext) :
  NativeAppIconSpec(context), Application.ActivityLifecycleCallbacks {

  private val application = context.applicationContext as Application
  private val preferences = context.getSharedPreferences("app-icon", Context.MODE_PRIVATE)
  private val aliases = listOf("Default", "Sapphire", "Amber", "Orchid").associateWith {
    ComponentName(context.packageName, "${context.packageName}.Launcher$it")
  }

  override fun initialize() {
    super.initialize()
    application.registerActivityLifecycleCallbacks(this)
  }

  override fun invalidate() {
    application.unregisterActivityLifecycleCallbacks(this)
    super.invalidate()
  }

  override fun isSupported() = true

  private fun enabledAliases() = aliases.filter { (name, component) ->
    when (context.packageManager.getComponentEnabledSetting(component)) {
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> name == "Default"
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      else -> false
    }
  }

  @Synchronized
  override fun getIcon(promise: Promise) {
    try {
      val icon = preferences.getString(WAITING, null) ?: enabledAliases().keys.single()
      promise.resolve(icon.takeUnless { it == "Default" })
    } catch (error: RuntimeException) {
      promise.reject("E_APP_ICON", error)
    }
  }

  @Synchronized
  override fun setIcon(name: String?, promise: Promise) {
    val selected = name ?: "Default"
    if (selected !in aliases) {
      promise.reject("E_APP_ICON", "Unknown launcher icon")
      return
    }
    preferences.edit().putString(WAITING, selected).apply()
    promise.resolve(null)
  }

  @Synchronized
  override fun onActivityStopped(activity: Activity) {
    if (activity !is MainActivity || activity.isChangingConfigurations) return
    val selected = preferences.getString(WAITING, null) ?: return
    try {
      if (selected !in enabledAliases()) switchTo(selected)
      preferences.edit().remove(WAITING).apply()
    } catch (error: RuntimeException) {
      // The choice stays and is tried again the next time.
      FLog.e(ReactConstants.TAG, "Could not change the launcher icon", error)
    }
  }

  private fun switchTo(selected: String) {
    val manager = context.packageManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val settings = aliases.map { (alias, component) ->
        val state = if (alias == selected) {
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        } else {
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        }
        PackageManager.ComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
      }
      manager.setComponentEnabledSettings(settings)
      return
    }
    val enabled = enabledAliases()
    // Enable first so the launcher always has an entry between the two updates.
    manager.setComponentEnabledSetting(
      aliases.getValue(selected),
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
      PackageManager.DONT_KILL_APP,
    )
    for (component in enabled.values) {
      manager.setComponentEnabledSetting(
        component,
        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
        PackageManager.DONT_KILL_APP,
      )
    }
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
  override fun onActivityStarted(activity: Activity) = Unit
  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) = Unit

  private companion object {
    /** The chosen icon that is not on the launcher yet. */
    const val WAITING = "waiting"
  }
}
