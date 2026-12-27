package expo.modules.deencounter

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Counts made outside the app wait here until the app takes them.
object CounterStore {
  private fun prefs(c: Context) = c.getSharedPreferences("deen_counter", Context.MODE_PRIVATE)
  private fun today() = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
  private fun pending(c: Context) = JSONObject(prefs(c).getString("pending", "{}") ?: "{}")

  @Synchronized fun setUp(c: Context, id: String, label: String, base: Int, volume: Boolean) {
    prefs(c).edit().putString("id", id).putString("label", label).putInt("base", base)
      .putString("baseDay", today()).putBoolean("volume", volume).apply()
  }

  fun setVolume(c: Context, on: Boolean) { prefs(c).edit().putBoolean("volume", on).apply() }
  // Whether the counter comes up by itself when the phone locks.
  fun auto(c: Context) = prefs(c).getBoolean("auto", false)
  fun setAuto(c: Context, on: Boolean) { prefs(c).edit().putBoolean("auto", on).apply() }

  @Synchronized fun setBase(c: Context, id: String, base: Int) {
    if (prefs(c).getString("id", "") == id) prefs(c).edit().putInt("base", base).putString("baseDay", today()).apply()
  }

  fun id(c: Context) = prefs(c).getString("id", "") ?: ""
  fun label(c: Context) = prefs(c).getString("label", "") ?: ""
  fun volume(c: Context) = prefs(c).getBoolean("volume", false)

  @Synchronized fun total(c: Context): Int {
    val base = if (prefs(c).getString("baseDay", "") == today()) prefs(c).getInt("base", 0) else 0
    return base + pending(c).optInt("${today()}|${id(c)}", 0)
  }

  // Returns false when nothing changed. A count never goes below zero.
  @Synchronized fun add(c: Context, n: Int): Boolean {
    if (id(c).isEmpty() || total(c) + n < 0) return false
    val all = pending(c)
    val key = "${today()}|${id(c)}"
    all.put(key, all.optInt(key, 0) + n)
    prefs(c).edit().putString("pending", all.toString()).apply()
    return true
  }

  @Synchronized fun take(c: Context): String {
    val all = prefs(c).getString("pending", "{}") ?: "{}"
    prefs(c).edit().remove("pending").apply()
    return all
  }

  @Synchronized fun clearId(c: Context) { prefs(c).edit().remove("id").apply() }
}
