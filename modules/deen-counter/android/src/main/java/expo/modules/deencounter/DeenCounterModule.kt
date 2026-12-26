package expo.modules.deencounter

import android.content.Intent
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DeenCounterModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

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
    Function("running") { CounterStore.id(context) }
    Function("volume") { CounterStore.volume(context) }
    Function("take") { CounterStore.take(context) }
  }
}
