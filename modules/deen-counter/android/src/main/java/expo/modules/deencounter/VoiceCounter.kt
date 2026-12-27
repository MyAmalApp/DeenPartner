package expo.modules.deencounter

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlin.concurrent.thread

// Reads the microphone while the person has voice counting open. Nothing is saved or sent.
object VoiceCounter {
  private const val RATE = 16000
  @Volatile private var running = false
  @Volatile var count = 0
    private set
  private var worker: Thread? = null

  @SuppressLint("MissingPermission") // The app asks for the microphone before calling this.
  fun start(): Boolean {
    stop()
    count = 0
    val frame = RATE / 50 // 20 ms
    val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    if (min <= 0) return false
    val record = try {
      AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, frame * 8))
    } catch (e: Exception) { return false }
    try {
      if (record.state != AudioRecord.STATE_INITIALIZED) { record.release(); return false }
      record.startRecording()
    } catch (e: Exception) { record.release(); return false }
    running = true
    worker = thread {
      val detector = VoiceDetector()
      val buffer = ShortArray(frame)
      while (running) {
        val size = record.read(buffer, 0, frame)
        if (size < 0) break
        detector.feed(buffer, size)
        count = detector.count
      }
      try { record.stop() } catch (e: Exception) {}
      record.release()
    }
    return true
  }

  fun stop(): Int {
    running = false
    worker?.join(500)
    worker = null
    return count
  }
}
