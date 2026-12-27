package com.rntempo.app

import android.annotation.SuppressLint
import android.app.Application
import android.app.NotificationChannel // @tempo-feature:push-notifications
import android.app.NotificationManager // @tempo-feature:push-notifications
import android.content.SharedPreferences
import android.os.Build // @tempo-feature:push-notifications
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // @tempo-feature:app-icons:start
          add(AppIconPackage())
          // @tempo-feature:app-icons:end
          // @tempo-feature:app-lock:start
          add(AppPrivacyPackage())
          // @tempo-feature:app-lock:end
        },
    )
  }

  // React Native saves the text direction in the background, and the restart after a change of
  // language ends the process before that is done. The next start would then mirror the layout but
  // not the arrows. This saves it at once: Android tells listeners before it pauses the screen, and
  // the restart begins only after that. A field, because Android keeps listeners weakly.
  @SuppressLint("ApplySharedPref")
  private val saveTextDirection =
    SharedPreferences.OnSharedPreferenceChangeListener { preferences, _ ->
      preferences.edit().commit()
    }

  override fun onCreate() {
    super.onCreate()
    getSharedPreferences(TEXT_DIRECTION_FILE, MODE_PRIVATE)
      .registerOnSharedPreferenceChangeListener(saveTextDirection)
    loadReactNative(this)
    createNotificationChannels() // @tempo-feature:push-notifications
  }

  // @tempo-feature:push-notifications:start
  // Android 8+ shows a notification only in a channel. FCM uses the "default" one (named in the manifest)
  // for notifications it displays while the app is closed. Creating an existing channel changes nothing,
  // so this runs on every start; the name is in res/values/strings.xml and values-ar/strings.xml.
  private fun createNotificationChannels() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(
      NotificationChannel(
        "default",
        getString(R.string.push_channel_default),
        NotificationManager.IMPORTANCE_DEFAULT,
      ),
    )
  }
  // @tempo-feature:push-notifications:end

  private companion object {
    // The file of React Native's I18nUtil.
    const val TEXT_DIRECTION_FILE = "com.facebook.react.modules.i18nmanager.I18nUtil"
  }
}
