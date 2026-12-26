package com.rntempo.app

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class AppPrivacyPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext) =
    if (name == NativeAppPrivacySpec.NAME) AppPrivacyModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    val name = NativeAppPrivacySpec.NAME
    mapOf(name to ReactModuleInfo(name, AppPrivacyModule::class.java.name, false, false, false, true))
  }
}
