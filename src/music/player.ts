import { clamp, smooth } from '../geography.ts'
import type { SharedScore } from '../online/protocol.ts'
import { cues, quiet, Rotation, type Cue } from './cues.ts'
import { MusicDirector, type Call, type Situation } from './director.ts'

export function cuePosition(cue: Cue, lead?: number) {
  if (cue.accent === undefined || lead === undefined) return cue.start
  return clamp(cue.accent - lead, cue.start, cue.end - 3)
}

// Different scenes compete with very different effects. Bring the score
// up as the worm's low end swells, without turning up quiet exploration.
function balance({ scene, lead }: Call) {
  switch (scene) {
    case 'worm':
    case 'below':
    case 'harvester':
      return 1.65 + 1.9 * smooth(clamp(1 - (lead ?? 0) / 20))
    case 'ride':
    case 'crossing':
      return 3.05
    case 'siege':
    case 'raid':
    case 'storm':
    case 'dogfight':
      return 2
    case 'loss':
    case 'arena':
    case 'finalist':
      return 1
    default:
      return quiet.has(scene) ? 1.02 : 1.45
  }
}

// Ordinary MP3 streams, two players for dissolves. Never decode an entire
// album (or even a full song) into resident stereo AudioBuffers.
class Deck {
  readonly media = new Audio()
  private gain: GainNode
  private generation = 0
  private started = false
  private waiting = false
  private failed = false
  blocked = false
  private boost = 1
  private offset = 0
  cue?: Cue
  level = 0
  constructor(ctx: AudioContext, bus: GainNode) {
    this.media.preload = 'auto'
    this.media.preservesPitch = true
    this.gain = ctx.createGain()
    this.gain.gain.value = 0
    ctx.createMediaElementSource(this.media).connect(this.gain).connect(bus)
  }
  load(cue: Cue, lead?: number, position?: number) {
    this.stop()
    this.cue = cue
    this.offset = position ?? cuePosition(cue, lead)
    this.media.src = '/api/music/' + cue.id + '?from=' + Math.round(this.offset * 1000)
    this.media.load()
    this.play()
  }
  stop() {
    this.generation++
    this.failed = this.started = this.waiting = this.blocked = false
    this.level = this.gain.gain.value = 0
    if (!this.cue) return
    this.media.pause()
    this.media.removeAttribute('src')
    this.media.load()
    this.media.playbackRate = 1
    this.cue = undefined
  }
  pause() {
    this.generation++
    this.waiting = false
    this.media.pause()
  }
  get broken() {
    return this.failed || !!this.media.error
  }
  get position() {
    return this.offset + this.media.currentTime
  }
  get remaining() {
    if (!this.cue || this.media.ended) return 0
    if (!this.started) return Infinity
    return this.cue.end - this.position
  }
  retry() {
    if (!this.blocked) return
    this.blocked = false
    this.play()
  }
  private play() {
    if (this.blocked || !this.media.paused || this.waiting || this.media.ended) return
    const generation = this.generation
    this.waiting = true
    void this.media.play().then(
      () => {
        if (this.generation === generation) this.waiting = false
      },
      (error) => {
        if (this.generation !== generation) return
        this.waiting = false
        // A browser awaiting a user gesture says nothing about the file.
        if (error?.name === 'NotAllowedError') this.blocked = true
        else this.failed = true
      },
    )
  }
  run() {
    const m = this.media
    if (!this.cue || this.broken) return false
    this.play()
    if (m.paused || m.seeking || m.readyState < 2 || m.ended) return false
    this.started = true
    return true
  }
  mix(level: number, now: number, boost = this.boost) {
    this.boost = boost
    this.level = level
    this.gain.gain.setTargetAtTime(level * boost * (this.cue?.gain ?? 0), now, 0.037)
  }
}

export class Soundtrack {
  private readonly ctx: AudioContext
  private readonly bus: GainNode
  private director = new MusicDirector()
  private readonly rotation = new Rotation()
  private readonly library = new Map<number, string>()
  private current: Deck
  private previous: Deck
  private call?: Call
  private nextAt = 0
  private loadedAt = 0
  private fadeAt?: number
  private fade = 0
  private previousLevel = 0
  private stopped = true
  private freeze?: number
  private blockedUntil = 0
  private level = 0
  private ready = false
  private suspendedAt = 0

  constructor(ctx: AudioContext, master: GainNode) {
    this.ctx = ctx
    this.bus = ctx.createGain()
    this.bus.gain.value = 0
    this.bus.connect(master)
    this.current = new Deck(ctx, this.bus)
    this.previous = new Deck(ctx, this.bus)
    void this.discover()
  }
  private async discover() {
    try {
      const response = await fetch('/api/music', { cache: 'no-store' })
      if (!response.ok) return
      const data = await response.json()
      for (const [id, name] of Object.entries(data)) {
        if (/^\d{3}$/.test(id) && typeof name === 'string') this.library.set(Number(id), name)
      }
    } catch {
      // Optional on other machines and in static builds.
    } finally {
      this.ready = true
    }
  }
  get label() {
    const cue = this.current.cue
    if (this.level === 0) return 'Music off'
    if (!this.ready) return ''
    if (this.current.blocked) return 'Resume to enable music'
    if (cue) return this.library.get(cue.id) ?? ''
    return this.library.size ? this.library.size + ' tracks' : 'No soundtrack available'
  }
  get heartbeat() {
    return (this.call?.scene === 'thirst' || this.call?.scene === 'critical') && !this.stopped
      ? this.current.level * this.level
      : 0
  }
  get atStrike() {
    const scene = this.call?.scene
    if (this.stopped || (scene !== 'worm' && scene !== 'below' && scene !== 'harvester')) return 0
    return this.current.level * this.level * smooth(clamp(1 - (this.call?.lead ?? 0) / 14))
  }
  set volume(value: number) {
    this.level = value
    if (!value) this.pause()
  }
  pause(finished = false) {
    if (this.stopped) return
    this.stopped = true
    this.suspendedAt = this.ctx.currentTime
    this.bus.gain.setTargetAtTime(0, this.suspendedAt, 0.035)
    // A quick revival can cancel the timer. Release the scene now so
    // extending a cue never holds the player in the loss score.
    if (finished) {
      this.call = undefined
      this.director = new MusicDirector()
    }
    this.freeze = window.setTimeout(() => {
      if (finished) {
        // A revival starts a new phrase, never the rest of the lament.
        this.current.stop()
        this.previous.stop()
      } else {
        this.current.pause()
        this.previous.pause()
      }
    }, 210)
  }
  resume() {
    if (this.level && this.current.blocked) {
      this.loadedAt = this.ctx.currentTime
      this.current.retry()
    }
  }
  private begin(cue: Cue, now: number, duration: number, position?: number) {
    // When interrupted mid-fade keep the more audible deck as the tail.
    if (this.current.level >= this.previous.level) {
      const out = this.current
      this.current = this.previous
      this.previous = out
    }
    this.previousLevel = this.previous.level
    this.current.load(cue, this.call?.lead, position)
    this.fade = duration
    this.loadedAt = now
    this.fadeAt = undefined
    this.blockedUntil = now + Math.max(2, duration)
  }

  // Correct small prediction errors without moving the pitch of the score.
  // For a changed target, crossfade to a second playhead well before impact.
  private sync(cue: Cue, lead: number | undefined, now: number) {
    const m = this.current.media
    let rate = 1
    if (cue.accent !== undefined && lead !== undefined && lead > 0 && cue.accent - lead >= cue.start) {
      const error = cue.accent - lead - this.current.position
      // A moving listener can gain a second every few strides. Avoid
      // cutting the phrase repeatedly while its deadline is still far off.
      const tolerance = Math.max(0.42, lead * 0.033, (lead - 6) * 0.17)
      if (Math.abs(error) > tolerance && lead > 1.5 && now >= this.blockedUntil) {
        this.begin(cue, now, Math.min(0.9, lead * 0.28))
        return
      }
      if (Math.abs(error) > 0.045) rate += clamp(error / Math.max(0.65, lead * 0.45), -0.035, 0.035)
    }
    if (Math.abs(m.playbackRate - rate) > 0.002 || (rate === 1 && m.playbackRate !== 1))
      m.playbackRate = rate
  }
  update(state: Situation, duck = false, shared?: SharedScore | null) {
    if (!this.library.size || !this.level || this.current.blocked) return
    const now = this.ctx.currentTime
    if (this.stopped) {
      window.clearTimeout(this.freeze)
      if (this.call) {
        const paused = now - this.suspendedAt
        if (this.fadeAt !== undefined) this.fadeAt += paused
        this.loadedAt += paused
        this.nextAt += paused
      }
      this.stopped = false
    }
    if (shared === null) {
      if (this.current.cue || this.previous.cue) {
        this.current.stop()
        this.previous.stop()
      }
      this.call = undefined
      return
    }
    const call = shared
      ? { scene: shared.scene, event: shared.serial, lead: shared.lead }
      : this.director.select(state, now)
    const { scene, lead } = call
    const changed = scene !== this.call?.scene || call.event !== this.call?.event
    this.call = call
    const calm = quiet.has(scene)
    this.bus.gain.setTargetAtTime(1.65 * this.level * (duck ? 0.34 : 1), now, duck ? 0.14 : 0.32)

    if (
      this.current.cue &&
      (this.current.broken || (this.fadeAt === undefined && now - this.loadedAt > 8))
    ) {
      this.library.delete(this.current.cue.id)
      this.current.stop()
      this.nextAt = now
    }
    if (
      changed ||
      (now >= this.nextAt && (!this.current.cue || (!shared && !calm && this.current.remaining <= 1.6)))
    ) {
      const cue = shared ? cues[scene][shared.index] : this.rotation.pick(scene, this.library)
      if (cue && this.library.has(cue.id)) {
        const fade = lead !== undefined ? clamp(lead * 0.25, 0.32, 2.4) : calm ? 3.8 : 1.15
        this.begin(cue, now, fade, shared?.position)
        this.nextAt = 0
      } else {
        // Even a partially installed album should leave room for the game.
        this.current.stop()
        this.previous.stop()
        this.nextAt = Infinity
        return
      }
    }
    const live = this.current
    if (!live.cue) return
    if (live.run()) {
      this.fadeAt ??= now
      if (shared) {
        // Correct slow starts and background tabs against the shared playhead.
        const error = shared.position - live.position
        if (Math.abs(error) > 0.55 && now >= this.blockedUntil && live.remaining > 1) {
          this.begin(live.cue, now, 0.28, shared.position)
          return
        }
        const rate = Math.abs(error) < 0.025 ? 1 : 1 + clamp(error / 3, -0.045, 0.045)
        if (Math.abs(rate - live.media.playbackRate) > 0.002) live.media.playbackRate = rate
      } else this.sync(live.cue, lead, now)
      if (this.current !== live) return
    }
    const t = this.fadeAt === undefined ? 0 : smooth(clamp((now - this.fadeAt) / this.fade))
    const tail = this.previous
    if (tail.cue) {
      if (t >= 1 || tail.remaining <= 0 || tail.broken) tail.stop()
      else {
        tail.run()
        tail.mix(this.previousLevel * Math.sqrt(1 - t) * clamp(tail.remaining), now)
      }
    }
    live.mix(Math.sqrt(t) * (calm ? smooth(clamp(live.remaining / 5)) : 1), now, balance(call))
    if (!shared && calm && live.remaining <= 0) {
      live.stop()
      this.nextAt = now + 10 + Math.random() * 17
    }
  }
}
