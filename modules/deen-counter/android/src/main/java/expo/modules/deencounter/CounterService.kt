package expo.modules.deencounter

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.VolumeProvider
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings

// Keeps a counter on the lock screen. With volume counting on, either volume button
// adds one, also while the screen is off (some phones block this).
class CounterService : Service() {
  private var session: MediaSession? = null
  private var screenOff: BroadcastReceiver? = null
  private val presses = Presses()

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == CLOSE) {
      // Counts already made stay saved until the app takes them.
      CounterStore.clearId(this)
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
    if (CounterStore.id(this).isEmpty()) {
      stopSelf()
      return START_NOT_STICKY
    }
    show()
    if (intent?.action == ADD) count(this, intent.getIntExtra("n", 1))
    listenToVolume(CounterStore.volume(this))
    watchScreen(CounterStore.auto(this))
    return START_STICKY
  }

  private fun listenToVolume(on: Boolean) {
    if (on == (session != null)) return
    session?.release()
    session = null
    if (!on) return
    val provider = object : VolumeProvider(VOLUME_CONTROL_RELATIVE, 100, 50) {
      override fun onAdjustVolume(direction: Int) {
        // Both buttons add one: pressing the wrong one must not take a count away.
        // Zero means the button was let go.
        if (direction == 0) return presses.release()
        when (presses.press(Integer.signum(direction), SystemClock.uptimeMillis())) {
          Presses.Result.COUNT -> count(this@CounterService, 1)
          Presses.Result.OFF -> volumeOff(this@CounterService)
          Presses.Result.NOTHING -> {}
        }
      }
    }
    session = MediaSession(this, "DeenCounter").apply {
      // Without a callback Android drops the volume presses while the screen is off.
      setCallback(object : MediaSession.Callback() {})
      setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 0, 1f).build())
      setPlaybackToRemote(provider)
      isActive = true
    }
  }

  // When the screen goes off, puts the counter up, so it is there at the next press of power.
  // Android allows this only with "display over other apps" switched on for the app.
  private fun watchScreen(on: Boolean) {
    if (on == (screenOff != null)) return
    screenOff?.let { unregisterReceiver(it) }
    screenOff = null
    if (!on) return
    screenOff = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        // Never over a call.
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (audio.mode != AudioManager.MODE_NORMAL || !Settings.canDrawOverlays(context)) return
        context.startActivity(Intent(context, CounterActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
    registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF))
  }

  private fun button(text: String, action: String, n: Int, code: Int): Notification.Action {
    val intent = Intent(this, CounterService::class.java).setAction(action).putExtra("n", n)
    val pending = PendingIntent.getService(this, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    return Notification.Action.Builder(null, text, pending).build()
  }

  private fun notification(): Notification {
    val open = Intent(this, CounterActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val builder = Notification.Builder(this, CHANNEL)
      .setSmallIcon(smallIcon())
      .setContentTitle("${CounterStore.label(this)}: ${CounterStore.total(this)}")
      .setContentText(if (CounterStore.volume(this)) "Volume buttons +1" else "DeenPartner")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      // Android shows at most three buttons. −1 is on the counter screen.
      .addAction(button("+1", ADD, 1, 1))
      .addAction(button("+33", ADD, 33, 2))
      .addAction(button("✕ Close", CLOSE, 0, 4))
    builder.setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
    return builder.build()
  }

  // The status bar draws only the shape of an icon, so the app icon would be a plain square.
  private fun smallIcon(): Int {
    val own = resources.getIdentifier("deen_note", "drawable", packageName)
    return if (own != 0) own else applicationInfo.icon
  }

  private fun show() {
    getSystemService(NotificationManager::class.java)
      .createNotificationChannel(NotificationChannel(CHANNEL, "Lock screen counter", NotificationManager.IMPORTANCE_LOW))
    if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    else startForeground(NOTE, notification())
  }

  override fun onDestroy() {
    session?.release()
    session = null
    watchScreen(false)
    super.onDestroy()
  }

  companion object {
    const val ADD = "deen.ADD"
    const val CLOSE = "deen.CLOSE"
    private const val CHANNEL = "deen_counter"
    private const val NOTE = 3301

    // Both volume buttons were pressed. The first of the two had already counted, so that one is taken back.
    fun volumeOff(c: Context) {
      CounterStore.add(c, -1)
      CounterStore.setVolume(c, false)
      @Suppress("DEPRECATION")
      val vibrator = c.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 150, 120, 150), -1))
      c.startForegroundService(Intent(c, CounterService::class.java))
    }

    // Used by the notification, the volume buttons and the counter screen.
    fun count(c: Context, n: Int) {
      if (!CounterStore.add(c, n)) return
      val total = CounterStore.total(c)
      // A longer buzz at every 33, so there is no need to look.
      val length = if (total > 0 && total % 33 == 0) 250L else 25L
      @Suppress("DEPRECATION")
      val vibrator = c.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      vibrator.vibrate(VibrationEffect.createOneShot(length, VibrationEffect.DEFAULT_AMPLITUDE))
      // Redraws the notification with the new number.
      c.startForegroundService(Intent(c, CounterService::class.java))
    }
  }
}
