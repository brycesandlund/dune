// Layered air, suit and sand sounds. All noise is generated locally.
export class Soundscape {
  stepLevel = 0.5
  private ctx?: AudioContext
  private bus!: GainNode
  private buffer!: AudioBuffer
  private winds: { amp: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }[] = []
  private breath!: GainNode
  private rasp!: BiquadFilterNode
  private volume = 0.68
  private breathing = 0
  private harmonics: GainNode[] = []
  private low!: GainNode
  private exertion = 0
  private distant = 16
  private playing = false

  start() {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
    this.playing = true
    this.level(this.volume)
  }
  pause() {
    if (!this.ctx) return
    this.playing = false
    this.level(this.volume)
  }
  level(v: number) {
    this.volume = v
    if (this.ctx) this.bus.gain.setTargetAtTime(this.playing ? v : 0, this.ctx.currentTime, 0.13)
  }
  private build() {
    const ctx = (this.ctx = new AudioContext())
    this.bus = ctx.createGain()
    this.bus.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.ratio.value = 6
    this.bus.connect(limiter).connect(ctx.destination)
    this.buffer = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    for (const [freq, q] of [
      [115, 0.72],
      [285, 1.2],
      [670, 3.8],
      [3050, 0.55],
    ]) {
      this.winds.push(this.layer(freq, q))
    }
    const mask = this.layer(790, 1.15)
    this.breath = mask.amp
    this.rasp = mask.filter
    this.low = this.layer(57, 1).amp
    // Quiet beating partials behind the wind. Stereo detuning makes the
    // drone seem to drift past rather than sit at the centre of the head.
    for (const [pitch, pan] of [
      [55, -0.04],
      [82.41, -0.44],
      [82.68, 0.44],
      [110.16, 0.3],
      [164.81, -0.58],
      [220.32, 0.63],
    ]) {
      const oscillator = ctx.createOscillator(),
        level = ctx.createGain(),
        spread = ctx.createStereoPanner()
      oscillator.frequency.value = pitch
      level.gain.value = 0
      spread.pan.value = pan
      oscillator.connect(level).connect(spread).connect(this.bus)
      oscillator.start()
      this.harmonics.push(level)
    }
  }
  private layer(freq: number, q: number) {
    const c = this.ctx!
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    const amp = c.createGain(),
      pan = c.createStereoPanner()
    amp.gain.value = 0
    source.buffer = this.buffer
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    source.connect(filter).connect(amp).connect(pan).connect(this.bus)
    source.start(0, Math.random() * 8)
    return { amp, filter, pan }
  }
  // Different transients for heel, breaking crust, grit and fabric.
  step(side: number, speed: number) {
    if (!this.ctx || !this.playing || !this.volume || !this.stepLevel) return
    const ctx = this.ctx,
      gain = this.stepLevel * Math.min(1.24, 0.36 + speed * 0.135)
    for (const [frequency, level, delay, tail, q] of [
      [116, 2.9, 0, 0.18, 0.6],
      [520, 0.45, 0.017, 0.17, 0.79],
      [3700, 0.12, 0.032, 0.21, 1.2],
      [1450, 0.115, 0.095, 0.26, 1.08],
      [235, 0.21, 0.13, 0.23, 0.88],
    ]) {
      const t = ctx.currentTime + delay
      const s = ctx.createBufferSource(),
        b = ctx.createBiquadFilter(),
        a = ctx.createGain(),
        p = ctx.createStereoPanner()
      s.buffer = this.buffer
      b.type = 'bandpass'
      b.Q.value = q
      const f = frequency * (0.77 + Math.random() * 0.4)
      b.frequency.setValueAtTime(f, t)
      b.frequency.exponentialRampToValueAtTime(f * 0.58, t + tail)
      a.gain.setValueAtTime(0, t)
      a.gain.linearRampToValueAtTime(level * gain, t + 0.013 + delay * 0.26)
      a.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      p.pan.value = side * 0.22
      s.connect(b).connect(a).connect(p).connect(this.bus)
      s.start(t, Math.random() * 8)
      s.stop(t + tail)
    }
  }
  update(dt: number, wind: number, yaw: number, sprint: number, exposure: number) {
    if (!this.ctx || !this.playing || !this.volume) return
    const time = this.ctx.currentTime
    const gust =
      (0.79 +
        0.22 * Math.sin(time * 0.64) +
        0.16 * Math.cos(time * 1.43) +
        0.06 * Math.sin(time * 2.58)) *
      exposure
    const intensity = wind * gust
    const pan = Math.cos(yaw + 0.25)
    const levels = [0.95, 0.32, 0.095, 0.034]
    for (let i = 0; i < 4; i++) {
      const layer = this.winds[i]
      layer.amp.gain.setTargetAtTime(levels[i] * Math.min(1.65, intensity), time, 0.18)
      layer.pan.pan.setTargetAtTime((i % 2 ? 1 : -1) * 0.55 * pan, time, 0.1)
    }
    const swell = 0.57 + 0.34 * Math.sin(time * 0.17) + 0.09 * Math.cos(time * 0.48)
    const tones = [0.037, 0.014, 0.012, 0.016, 0.011, 0.006]
    this.harmonics.forEach((amp, i) => {
      const pulse = 0.56 + 0.44 * Math.cos(time * (0.14 + i * 0.047) + i * 2.2)
      amp.gain.setTargetAtTime(tones[i] * pulse * swell * Math.min(1, wind * exposure), time, 0.7)
    })
    this.winds[2].filter.frequency.setTargetAtTime(345 + gust * 235, time, 0.55)
    this.exertion += (sprint - this.exertion) * dt * (sprint > this.exertion ? 0.65 : 0.16)
    this.breathing += dt * (1.15 + this.exertion * 2.22)
    const wave = Math.sin(this.breathing)
    this.breath.gain.setTargetAtTime((0.029 + 0.13 * this.exertion) * wave * wave, time, 0.06)
    this.rasp.frequency.setTargetAtTime(760 + 370 * wave, time, 0.14)
    // A distant movement beneath the dunes, independent of the wind.
    this.distant -= dt
    if (this.distant < 0) {
      this.distant = 33 + Math.random() * 48
      this.low.gain.setValueAtTime(0, time)
      this.low.gain.linearRampToValueAtTime(1.24, time + 2.3)
      this.low.gain.exponentialRampToValueAtTime(0.001, time + 7.5)
    }
  }
}
