package expo.modules.deencounter

import android.app.Activity
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextClock
import android.widget.TextView

// A full screen counter that stays above the lock screen: lock the phone, press power,
// and it is there. It shows nothing else from the app and opens nothing else.
class CounterActivity : Activity() {
  private lateinit var title: TextView
  private lateinit var circle: TextView
  private val handler = Handler(Looper.getMainLooper())
  // Also picks up counts made with the volume buttons while the screen was off.
  private val refresh = object : Runnable {
    override fun run() {
      // Closed from the notification.
      if (CounterStore.id(this@CounterActivity).isEmpty()) return finish()
      draw()
      handler.postDelayed(this, 500)
    }
  }

  private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true)
    else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)

    title = text(22f, Color.WHITE)
    circle = text(96f, Color.WHITE).apply {
      background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#135C45")) }
      setOnClickListener { CounterService.count(this@CounterActivity, 1); draw() }
    }
    val minus = text(20f, Color.parseColor("#B9D5C8")).apply {
      text = "−1"
      setPadding(dp(32), dp(12), dp(32), dp(12))
      setOnClickListener { CounterService.count(this@CounterActivity, -1); draw() }
    }
    val close = text(28f, Color.parseColor("#B9D5C8")).apply {
      text = "✕"
      setPadding(dp(32), dp(12), dp(32), dp(12))
      setOnClickListener { finish() }
    }
    // This screen covers the lock screen's own clock, so it shows the time itself.
    // TextClock follows the phone's 12 or 24 hour setting.
    val clock = TextClock(this).apply {
      textSize = 44f
      setTextColor(Color.WHITE)
      gravity = Gravity.CENTER
    }
    val date = TextClock(this).apply {
      format12Hour = "EEE, d MMM"
      format24Hour = "EEE, d MMM"
      textSize = 15f
      setTextColor(Color.parseColor("#B9D5C8"))
      gravity = Gravity.CENTER
    }
    // As wide as the screen allows, and short enough to leave room on small screens.
    val screen = resources.displayMetrics
    val size = minOf((screen.widthPixels * 0.9f).toInt(), (screen.heightPixels * 0.48f).toInt())
    setContentView(LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#0B1F18"))
      addView(clock)
      addView(date)
      addView(title, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(20) })
      addView(circle, LinearLayout.LayoutParams(size, size).apply { topMargin = dp(20); bottomMargin = dp(20) })
      addView(minus)
      addView(close)
    })
  }

  private fun text(size: Float, color: Int) = TextView(this).apply {
    textSize = size
    setTextColor(color)
    gravity = Gravity.CENTER
    isHapticFeedbackEnabled = true
  }

  private fun draw() {
    title.text = CounterStore.label(this)
    circle.text = CounterStore.total(this).toString()
  }

  // With volume counting on, either button adds one, so a wrong press never takes away.
  override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
    val volumeKey = code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN
    if (!volumeKey || !CounterStore.volume(this)) return super.onKeyDown(code, event)
    // Holding the button down counts only once.
    if (event.repeatCount == 0) { CounterService.count(this, 1); draw() }
    return true
  }

  override fun onResume() {
    super.onResume()
    handler.post(refresh)
  }

  override fun onPause() {
    handler.removeCallbacks(refresh)
    super.onPause()
  }
}
