import type { Recordings } from '../recordings.ts'
import { pit, type Trial } from './duel.ts'

// Arrakis goes silent during the crossing. Keep this mix on the same volume,
// limiter and pause controls. The distant walls return a soft, late echo.
export class TerraceSound {
  private out: GainNode
  private pit: GainNode
  private noise: AudioBuffer
  private clips: Recordings
  private crowd: ReturnType<Recordings['loop']>
  private step = 0
  private theirStep = 0
  private sequence = 0
  private dropped = false
  private swing = false

  constructor(ctx: AudioContext, master: GainNode, noise: AudioBuffer, clips: Recordings) {
    this.noise = noise
    this.clips = clips
    this.out = ctx.createGain()
    this.out.connect(master)
    this.pit = ctx.createGain()
    this.pit.connect(this.out)
    const delay = ctx.createDelay(2),
      echo = ctx.createGain(),
      wall = ctx.createBiquadFilter()
    delay.delayTime.value = (2 * pit.x) / 343
    wall.frequency.value = 1350
    echo.gain.value = 0.102
    this.pit.connect(delay).connect(wall).connect(echo).connect(this.out)
    this.crowd = clips.loop(ctx, 'terraces', this.out)
  }
  private sound(
    f: number,
    end: number,
    level: number,
    duration: number,
    pan = 0,
    wait = 0,
    ring = false,
  ) {
    const ctx = this.out.context
    const t = ctx.currentTime + wait
    const env = ctx.createGain(),
      side = ctx.createStereoPanner()
    side.pan.value = pan
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + Math.min(0.016, duration * 0.086))
    env.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    env.connect(side).connect(this.pit)
    let freq
    if (ring) {
      const o = ctx.createOscillator()
      freq = o.frequency
      o.connect(env)
      o.start(t)
      o.stop(t + duration)
    } else {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter()
      src.buffer = this.noise
      filter.type = 'bandpass'
      filter.Q.value = 1.15
      freq = filter.frequency
      src.connect(filter).connect(env)
      src.start(t, Math.random() * 6, duration)
    }
    freq.setValueAtTime(f, t)
    freq.exponentialRampToValueAtTime(end, t + 0.81 * duration)
  }
  update(m: Trial, foot: number, audible: boolean) {
    const ctx = this.out.context as AudioContext
    const f = m.foe,
      dx = f.x - m.x,
      dz = f.z - m.z
    const dir = Math.sin(Math.atan2(dx, dz) - m.yaw) * 0.78
    const near = 1 / (1 + 0.33 * Math.hypot(dx, dz))
    const fight = m.stage === 'fight'
    const gallery = m.stage === 'entry'
    this.crowd.set(
      gallery ? 0.39 : fight ? (m.dropped ? 0.33 : 0.22) : 0.26,
      0.88,
      gallery ? 7400 : m.stage === 'dead' ? 420 : 3000,
    )
    const step = Math.floor(m.phase / Math.PI),
      other = Math.floor(f.stride / Math.PI)
    if (audible && foot && fight) {
      if (this.step !== step) this.sound(265, 82, foot * 1.34, 0.24, step % 2 ? 0.19 : -0.19)
      if (this.theirStep !== other) this.sound(369, 105, near * foot * 1.61, 0.215, dir)
      if (!this.swing && f.swing > 0) this.sound(830, 3050, near * 0.73, 0.38, dir)
    }
    this.swing = f.swing > 0
    this.step = step
    this.theirStep = other
    // A hit in the same network tick must never swallow the crowd reaction.
    if (m.dropped && !this.dropped) {
      this.dropped = true
      if (audible && m.age - m.dropped.at < 0.6) {
        this.sound(870, 96, 0.174, 0.45, -0.29, 0, true)
        this.sound(375, 141, 1.72, 0.33, -0.38, 0.94)
        this.sound(1425, 1154, 0.057, 0.55, -0.38, 0.95, true)
        void this.clips.applause(ctx, this.out, 0.99)
      }
    }
    if (m.sequence === this.sequence) return
    this.sequence = m.sequence
    if (!audible || m.age - m.soundAt > 0.43) return
    switch (m.cue) {
      case 'gate':
        this.sound(109, 54, 0.122, 1.4, 0, 0, true)
        this.sound(344, 76, 1.44, 1.4, 0, 0.05)
        break
      case 'cut':
      case 'thrust':
      case 'guard':
        this.sound(493, 2462, 0.389, 0.49, 0.21)
        this.sound(2270, 832, 0.31, 0.32, m.stab ? 0.12 : -0.35, 0.135)
        break
      case 'parry':
      case 'steel':
      case 'shield':
        this.sound(2130, 682, 1.37, 0.202, dir)
        for (const h of [919, 1454, 2580, 3612])
          this.sound(h, h * 0.995, 62 / h, m.cue === 'parry' ? 0.79 : 0.46, dir, 0, true)
        if (m.cue === 'shield') this.sound(164, 824, 0.134, 0.27, 0, 0, true)
        break
      case 'fall':
      case 'victory':
      case 'wound':
      case 'hit':
      case 'death':
        this.sound(472, 87, 2.4, 0.34, dir)
        this.sound(154, 47, 0.185, 0.4, dir, 0, true)
        if (m.cue === 'fall' || m.cue === 'victory' || m.cue === 'death') {
          this.sound(250, 111, 2.16, 0.5, dir, 0.44)
          if (m.cue !== 'death')
            void this.clips.applause(ctx, this.out, m.cue === 'victory' ? 0.82 : 0.39)
        }
    }
  }
  dispose() {
    this.crowd.stop()
    this.out.gain.setTargetAtTime(0, this.out.context.currentTime, 0.045)
  }
}
