package expo.modules.deencounter

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DeenCounterModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun keepScreenOn(on: Boolean) {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("DeenCounter")

    Function("start") { id: String, label: String, base: Int, volume: Boolean ->
      CounterStore.setUp(context, id, label, base, volume)
      context.startForegroundService(Intent(context, CounterService::class.java))
    }
    Function("stop") {
      CounterStore.clearId(context)
      context.stopService(Intent(context, CounterService::class.java))
    }
    Function("setBase") { id: String, base: Int ->
      CounterStore.setBase(context, id, base)
      // Redraws the notification with the new number.
      if (CounterStore.id(context) == id) context.startForegroundService(Intent(context, CounterService::class.java))
    }
    Function("open") {
      context.startActivity(Intent(context, CounterActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("setAuto") { on: Boolean ->
      CounterStore.setAuto(context, on)
      if (CounterStore.id(context).isNotEmpty()) context.startForegroundService(Intent(context, CounterService::class.java))
    }
    Function("auto") { CounterStore.auto(context) }
    Function("canOverlay") { Settings.canDrawOverlays(context) }
    // Opens the phone's own settings page where the person can allow it.
    Function("askOverlay") {
      context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("running") { CounterStore.id(context) }
    Function("volume") { CounterStore.volume(context) }
    Function("take") { CounterStore.take(context) }

    // Voice counting runs only while the app is in front, with the screen kept on.
    Function("startVoice") {
      val started = VoiceCounter.start()
      if (started) keepScreenOn(true)
      started
    }
    Function("voiceCount") { VoiceCounter.count }
    Function("stopVoice") {
      keepScreenOn(false)
      VoiceCounter.stop()
    }
    OnActivityEntersBackground { VoiceCounter.stop() }
    OnDestroy { VoiceCounter.stop() }
  }
}
