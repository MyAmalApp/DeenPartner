package expo.modules.deencounter

// Turns volume button events into counts: one for each press, however long it is held.
// Both buttons together turn volume counting off. Plain Kotlin, so it can be tested without a phone.
class Presses {
  enum class Result { COUNT, NOTHING, OFF }

  private var held = 0
  private var last = 0L
  // Most phones say when a button is let go. Until one has, only the timing can tell.
  private var sawRelease = false

  fun release() {
    held = 0
    sawRelease = true
  }

  // direction: 1 for volume up, -1 for volume down. now: a clock in milliseconds.
  fun press(direction: Int, now: Long): Result {
    val gap = now - last
    last = now
    if (held != 0 && direction != held && (if (sawRelease) gap < 1500 else gap < 150)) {
      held = 0
      return Result.OFF
    }
    // A held button repeats every few dozen milliseconds, after a first pause of about half a second.
    val stillDown = direction == held && gap < (if (sawRelease) 1500 else 700)
    held = direction
    return if (stillDown) Result.NOTHING else Result.COUNT
  }
}
