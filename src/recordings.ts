// Decode each stem once, sharing immutable sample data across independent
// playheads. Synthesis continues if a file cannot be decoded or is offline.
export class Recordings {
  private readonly clips = new Map<string, Promise<AudioBuffer | undefined>>()

  private load(ctx: AudioContext, name: string) {
    let clip = this.clips.get(name)
    if (!clip) {
      clip = fetch('/audio/' + name + '.wav')
        .then(async (r) => (r.ok ? ctx.decodeAudioData(await r.arrayBuffer()) : undefined))
        .catch(() => undefined)
      this.clips.set(name, clip)
    }
    return clip
  }

  async pickup(ctx: AudioContext, out: AudioNode, name: 'flask' | 'clasp') {
    const start = ctx.currentTime
    const clip = await this.load(ctx, name)
    // A late response shouldn't make an unrelated action sound like a pickup.
    if (!clip || ctx.currentTime - start > 0.32) return
    const src = ctx.createBufferSource()
    src.buffer = clip
    src.playbackRate.value = 0.965 + Math.random() * 0.07
    const level = ctx.createGain()
    level.gain.value = name === 'flask' ? 0.58 : 0.47
    src.connect(level).connect(out)
    src.start(ctx.currentTime)
  }

  async charge(ctx: AudioContext, out: AudioNode, gain: number, bearing: number) {
    const start = ctx.currentTime
    const buffer = await this.load(ctx, 'charge')
    if (!buffer || ctx.currentTime - start > 0.75) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = 0.9 + Math.random() * 0.15
    const level = ctx.createGain()
    level.gain.value = 2.1 * gain
    const direction = ctx.createStereoPanner()
    direction.pan.value = bearing
    const air = ctx.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 1000 + 5900 * gain
    source.connect(air).connect(level).connect(direction).connect(out)
    source.start()
  }
  async applause(ctx: AudioContext, out: AudioNode, power: number) {
    const start = ctx.currentTime
    const buffer = await this.load(ctx, 'acclaim')
    if (!buffer || ctx.currentTime - start > 0.5) return
    const s = ctx.createBufferSource()
    s.buffer = buffer
    s.playbackRate.value = 0.91 + Math.random() * 0.1
    const level = ctx.createGain()
    level.gain.value = power
    s.connect(level).connect(out)
    s.start()
  }
  loop(
    ctx: AudioContext,
    name: 'shear' | 'front' | 'crawler' | 'court' | 'rigging' | 'terraces',
    out: AudioNode,
  ) {
    const level = ctx.createGain()
    const pan = ctx.createStereoPanner()
    const low = ctx.createBiquadFilter()
    level.gain.value = 0
    low.type = 'lowpass'
    low.Q.value = -3
    low.connect(level).connect(pan).connect(out)
    let source: AudioBufferSourceNode | undefined
    let released = false
    let speed = 1
    if (typeof ctx.decodeAudioData === 'function') {
      void this.load(ctx, name).then((buffer) => {
        if (!buffer || released) return
        source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true
        source.playbackRate.value = speed
        const onset = ctx.createGain()
        onset.gain.value = 0
        onset.gain.setTargetAtTime(1, ctx.currentTime, 0.17)
        source.connect(onset).connect(low)
        source.start(ctx.currentTime, Math.random() * buffer.duration)
      })
    }
    return {
      set(gain: number, rate: number, cutoff: number, bearing = 0) {
        const t = ctx.currentTime
        speed = rate
        source?.playbackRate.setTargetAtTime(speed, t, 0.09)
        level.gain.setTargetAtTime(gain, t, 0.075)
        pan.pan.setTargetAtTime(bearing, t, 0.06)
        low.frequency.setTargetAtTime(cutoff, t, 0.09)
      },
      stop() {
        released = true
        const t = ctx.currentTime
        level.gain.setTargetAtTime(0, t, 0.04)
        source?.stop(t + 0.36)
      },
    }
  }
}
