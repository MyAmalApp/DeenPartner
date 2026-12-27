package expo.modules.deencounter

import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

// Counts one for each thing said, told apart by the short pause after it. It listens only
// to loudness, so it works for any words and keeps no sound. No Android code here, so it can be tested.
class VoiceDetector(private val frameMs: Int = 20) {
  var count = 0
    private set
  private var floor = -60.0 // how loud the room is, in decibels below full scale
  private var frames = 0
  private var loud = 0
  private var quiet = 0
  private var length = 0
  private var speaking = false

  fun feed(samples: ShortArray, size: Int) {
    if (size <= 0) return
    var sum = 0.0
    for (i in 0 until size) sum += samples[i].toDouble() * samples[i]
    val level = 20 * log10(max(sqrt(sum / size), 1.0) / 32768.0)
    // The first half second only learns how loud the room is.
    if (frames < 500 / frameMs) {
      floor = if (frames == 0) level else floor * 0.9 + level * 0.1
      frames++
      return
    }
    if (!speaking) {
      // Follows a quieter room quickly and a noisier one slowly.
      floor += (level - floor) * (if (level < floor) 0.2 else 0.01)
      loud = if (level > max(floor + 12, -50.0)) loud + 1 else 0
      if (loud * frameMs >= 60) { speaking = true; length = loud; quiet = 0 }
      return
    }
    length++
    quiet = if (level < max(floor + 8, -54.0)) quiet + 1 else 0
    if (quiet * frameMs >= 220) {
      // Shorter than this is a click or a tap, not a word.
      if ((length - quiet) * frameMs >= 250) count++
      speaking = false
      loud = 0
    } else if (length * frameMs >= 8000) {
      // A sound that never stops is the room itself, such as a fan starting. Learn it, do not count it.
      floor = level
      speaking = false
      loud = 0
    }
  }
}
