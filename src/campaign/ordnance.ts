import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { Scene } from '@babylonjs/core/scene'
import type { Direction } from '../cycle.ts'
import { Model, type V, iron } from '../works/model.ts'
import { clamp, smooth } from '../geography.ts'
import { missilePosition, type Missile } from './bombardment.ts'
import { tracer } from './battle.ts'
import { Batch } from './batches.ts'
import vertexSource from '../shaders/columnFire.vert.glsl?raw'
import fragmentSource from '../shaders/columnFire.glsl?raw'

const flame: V = [1, 0.394, 0.082],
  white: V = [1, 0.874, 0.626],
  blue: V = [0.19, 0.71, 1],
  cool: V = [0.39, 0.753, 0.92]
const amber: V = [1, 0.68, 0.31]
const sparks = Array.from({ length: 79 }, (_, k) => ({
  x: Math.cos(k * 12.907),
  z: Math.sin(k * 53.397),
  y: 0.21 + 0.97 * Math.abs(Math.sin(k * 21.586)),
  phase: Math.abs(Math.cos(7.1741 * k)),
  r: 0.837 + 0.32 * Math.cos(97.62 * k),
}))
const offset = (p: Direction, x: number, y: number, z: number) => ({
  x: p.x + x,
  y: p.y + y,
  z: p.z + z,
})

// Deep, sorted, premultiplied billows and emissive lines share one camera-
// facing batch. Only the visible part of each projectile's history is kept.
export function ordnance(scene: Scene, grain: BaseTexture) {
  const m = new Model()
  m.face(iron, [-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0])
  const shader = new ShaderMaterial(
    'front line',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position'],
      uniforms: ['view', 'viewProjection', 'eye', 'night', 'veil'],
      samplers: ['grain'],
      needAlphaBlending: true,
    },
  )
  shader.backFaceCulling = false
  shader.disableDepthWrite = true
  shader.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF
  shader.setTexture('grain', grain)
  const capacity = 3936
  const batch = new Batch(scene, shader, 'shock fronts', m, capacity)
  batch.mesh.alphaIndex = 19
  const cache = new Float32Array(capacity * 16),
    depth = new Float32Array(capacity),
    order: number[] = []
  const lights = new Array<number>(4 * 4).fill(0),
    ranking = new Float32Array(4)
  const viewer = Vector3.Zero()
  let reach = 2700
  let eye: Direction = { x: 0, y: 0, z: 0 },
    dark = 0
  function begin(p: Direction, night: number, veil: number) {
    eye = p
    dark = night
    order.length = 0
    lights.fill(0)
    ranking.fill(0)
    shader.setVector3('eye', viewer.set(p.x, p.y, p.z))
    shader.setFloat('night', night)
    shader.setFloat('veil', veil)
  }
  function finish() {
    order.sort((i, j) => depth[j] - depth[i])
    for (let i = 0; i < order.length; i++) {
      const at = order[i] * 16
      for (let k = 0; k < 16; k++) batch.data[i * 16 + k] = cache[at + k]
    }
    batch.count = order.length
    batch.flush()
  }
  function illuminate(p: Direction, r: number) {
    const score = r / (12 + Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z))
    let min = 0
    for (let i = 1; i < 4; i++) if (ranking[i] < ranking[min]) min = i
    if (score <= ranking[min]) return
    ranking[min] = score
    const k = min * 4
    lights[k] = p.x
    lights[k + 1] = p.y
    lights[k + 2] = p.z
    lights[k + 3] = r
  }
  function puff(
    p: Direction,
    w: number,
    h: number,
    type: number,
    age: number,
    seed: number,
    power: number,
    color: V,
    alpha: number,
    x = 0,
    y = 0,
    z = 0,
  ) {
    if (order.length >= capacity || w <= 0 || alpha < 0 || power < 0) return
    const d2 = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2
    if (d2 > reach ** 2 || d2 < 0.001) return
    const n = order.length,
      k = n * 16
    order.push(n)
    depth[n] = d2
    const a = cache
    a[k] = p.x
    a[k + 1] = p.y
    a[k + 2] = p.z
    a[k + 3] = w
    a[k + 4] = x
    a[k + 5] = y
    a[k + 6] = z
    a[k + 7] = h
    a[k + 8] = type
    a[k + 9] = age
    a[k + 10] = seed
    a[k + 11] = power
    a[k + 12] = color[0]
    a[k + 13] = color[1]
    a[k + 14] = color[2]
    a[k + 15] = alpha
  }
  function contact(p: Direction) {
    puff(p, 0.56, 0.54, 6, 0, 0, 0, [0.022, 0.017, 0.014], 0.51)
  }
  function flare(p: Direction, size: number, power: number, color: V = flame) {
    puff(p, size, size, 0, 0, 0, power, color, 0)
  }
  function dust(p: Direction, age: number, k: number, r: number, a: number) {
    const v = 0.32 + 0.65 * (1 - dark)
    puff(p, r, r * 0.67, 5, age, k, 0, [0.67 * v, 0.507 * v, 0.371 * v], a)
  }
  function trail(
    a: Direction,
    b: Direction,
    width: number,
    power: number,
    color: V = white,
    ash = false,
  ) {
    const p = tracer(a, b, 0.5)
    const visible = width + Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) * (ash ? 0.00068 : 0.002)
    puff(
      p,
      visible,
      visible,
      ash ? 2 : 3,
      0,
      p.y,
      power,
      color,
      ash ? power : 0,
      p.x - a.x,
      p.y - a.y,
      p.z - a.z,
    )
  }
  function wall(p: Direction, r: number, phase: number) {
    puff(p, r, r * 1.14, 4, phase, phase * 2, 0.56 + 0.37 * Math.sin(phase), blue, 0.09)
  }
  function duel(p: Direction & { yaw: number }, phase: number, index: number) {
    const b = offset(p, Math.sin(p.yaw ?? 0) * 0.69, 1.17 + 0.26 * Math.cos(index), 0.083)
    if ((index + Math.floor(phase * 1.12)) % 3 === 1) wall(b, 0.84, phase + index * 0.8)
    flare(b, 0.68, 2.03, amber)
    for (let j = 0; j < 3; j++) {
      const f = sparks[(index + j) % 79]
      trail(b, offset(b, f.x * 0.42, f.y * 0.23, f.z * 0.19), 0.021, 1.43)
    }
  }
  function fire(p: Direction, age: number, id: number, r: number, heat = 1, count = 8) {
    if (age < 0 || age > 15) return
    const u = clamp(age / 1.76)
    const base = r * (0.27 + 0.89 * (1 - Math.exp(-3.83 * age)))
    const ignite = clamp((2.38 - age) * 0.59) * heat
    if (age < 3.6) {
      const glow = heat * (2.68 * Math.exp(-age * 2.77) + 0.41 * (1 - clamp(age / 3.6)))
      flare(offset(p, 0, 0.41 * base, 0), r * (4.8 - 1.3 * u), glow, flame)
      illuminate(offset(p, 0, 0.69 * base, 0), r * (6.7 + 6 * glow) * clamp((3.6 - age) * 0.86))
    }
    if (age < 1.74 && heat > 0)
      for (let i = 0; i < 12; i++) {
        const s = sparks[(id * 11 + i) % 79]
        const v = age * r * (0.91 + s.phase)
        const k = v * 0.92
        const g = r * age * age * 0.97
        if (s.y * v < g) continue
        const a = offset(p, s.x * k, s.y * k - g, s.z * k)
        const b = offset(p, s.x * v, s.y * v - g, s.z * v)
        trail(a, b, r * 0.018, 2.34 * (1 - age / 1.74), i % 3 ? amber : flame)
      }
    const a = 1 - smooth(clamp((age - 4) / 10))
    if (a <= 0) return
    for (let i = 0; i < count; i++) {
      const s = sparks[(id * 17 + i) % 79]
      const width = base * s.r * (i ? 0.641 : 0.888) * (1 + 0.174 * age)
      const t = age * (0.39 + s.phase * 0.31)
      const b = offset(
        p,
        base * (s.x * (i ? 0.842 : 0.11) + 0.139 * age),
        base * (i ? s.y * 0.77 : 0.39) + base * (0.41 * t + 0.38 * u),
        base * s.z * (i ? 0.746 : 0.19),
      )
      puff(
        b,
        width,
        width * (1.131 + t * 0.058),
        1,
        t,
        s.phase * 26 + id,
        ignite * (i ? 0.68 + s.phase * 0.49 : 1.14),
        white,
        0.87 * a,
      )
    }
    if (age < 5)
      for (let i = 0; i < 5; i++) {
        const a = age * 1.31 + i * 1.256
        const v = base * (0.46 + age * 0.73)
        dust(
          offset(p, Math.cos(a * 0.04 + i * 1.256) * v, base * 0.2, Math.sin(a * 0.04 + i * 1.256) * v),
          age,
          id + i,
          base * (0.71 + 0.25 * age),
          0.81 * (1 - age / 5),
        )
      }
  }
  function blaze(p: Direction, t: number, id: number, r: number) {
    for (let i = 0; i < 11; i++) {
      const s = sparks[(id + i * 5) % 79]
      const a = (t * 0.159 + s.phase + i * 0.22) % 1
      const rad = r * (0.621 + a * 1.17)
      const b = offset(p, r * (s.x * 0.61 + a * a * 3.7), r * a * 6.67, r * 0.54 * s.z)
      const hot = clamp(1.21 - 3.72 * a)
      puff(
        b,
        rad,
        1.28 * rad,
        1,
        a * 2,
        id + i,
        hot,
        white,
        0.934 * (1 - smooth(clamp((a - 0.61) / 0.39))),
      )
    }
    const v = 0.73 + 0.22 * Math.sin(t * 11 + id)
    flare(p, r * 3.1, v)
    illuminate(offset(p, 0, r * 0.5, 0), r * (4 + v * 3))
  }
  // Falling fragments and cold rock dust follow the slope independently
  // of the rising gases. Give each impact its own fan, even in one salvo.
  function breach(p: Direction, age: number, id: number, sign: number) {
    if (age < 0 || age > 22) return
    const r = sparks[id % 79]
    const start = clamp(age / 0.89)
    const spread = 18 * r.r * (0.22 + 0.82 * smooth(start))
    if (age < 2.6) {
      const flash = clamp(1 - age / 2.6) * (0.58 + 1.12 * Math.exp(-age * 3))
      flare(offset(p, 0, 4, -9 * sign), 104 * r.r, flash, amber)
      illuminate(p, (92 + 104 * flash) * clamp((2.6 - age) * 1.6))
      for (let j = 0; j < 5; j++) {
        const q = sparks[(id * 3 + 12 * j) % 79]
        const v = spread * (0.4 + 0.78 * q.phase)
        const u = offset(p, v * q.x, v * (q.y - 0.57) + 4 * age, -sign * v * (0.44 + 0.54 * q.z))
        const w = spread * (1.1 + 0.26 * q.y)
        puff(
          u,
          w,
          w,
          1,
          age * 0.53,
          q.phase * 26 + id,
          clamp(1.19 - age * (0.7 + q.phase * 0.22)),
          white,
          0.91 * clamp((2.6 - age) * 1.4),
        )
      }
    }
    if (age < 4.6)
      for (let j = 0; j < 6; j++) {
        const q = sparks[(id + 7 * j) % 79]
        const speed = 16 + q.phase * 26
        const rock = (t: number) =>
          offset(
            p,
            t * speed * q.x,
            t * speed * (q.y - 0.42) - 7.6 * t * t,
            -sign * t * (speed + 7 * q.z),
          )
        const a = rock(age)
        if (a.y < 0) continue
        trail(
          rock(Math.max(0, age - 0.38)),
          a,
          1 + 1.6 * age,
          0.42 * clamp(1 - age / 4.6),
          [0.19, 0.145, 0.089],
          true,
        )
        if (age < 1.27) trail(rock(age - 0.053), a, 0.5, 2 * (1 - age / 1.27), amber)
        else puff(a, 1.2, 1.2, 5, age, j, 0, [0.05, 0.042, 0.031], 0.98)
      }
    // Grit boils out, cascades, and hangs at the foot of the escarpment.
    const v = 1 - 0.7 * dark
    const base = clamp((22 - age) / 9)
    for (let j = 0; j < 7; j++) {
      const q = sparks[(id * 11 + 3 * j) % 79]
      const t = age - 0.15 * j
      if (t <= 0) continue
      const u = 1 - Math.exp(-0.33 * t)
      const radius = (7 + u * 49 + 1.04 * t) * q.r
      const lift = j < 2
      const descent = lift
        ? -t * (j === 0 ? 3.6 : 1.8)
        : Math.min(4.02 * t * t, Math.max(0, p.y - 9)) * ((j - 1) * 0.2)
      const y = p.y + u * q.y * 18 - descent
      const b = offset(p, u * q.x * 51 + t * 1.48, y - p.y, -sign * (6 + u * (11 + j * 7 + q.z * 13)))
      const tone = (0.23 + 0.23 * q.phase + 0.094 * clamp(t * 0.27) + 0.26 * clamp(1 - t / 2.16)) * v
      puff(
        b,
        radius,
        radius * (lift ? 1.29 : 1.07),
        5.4,
        0.64 * t,
        id + 11 * j,
        0,
        [tone * 1.07, tone * 0.961, tone * 0.87],
        base * 0.71 * clamp(t * 0.93),
      )
    }
  }
  // A streak alone reads as small-arms fire. Give the casing a visible
  // nozzle, a decaying turbulent wake, then a very different shield contact.
  function penetration(m: Missile, t: number, dim: boolean) {
    const { id, scale: k, to, brake } = m
    reach = 6600
    const key = id + 1000
    const glow = dim ? 0.38 : 1
    const hot: V = [1, 0.16, 0.036]
    const head = missilePosition(m, t)
    const rear = (when: number, length: number) =>
      offset(missilePosition(m, when), length * m.dx, length, length * m.dz)
    if (t < 0) {
      const engine = rear(t, 14.93 * m.casing)
      const thrust = 1 - smooth(clamp((t + brake + 0.41) / 0.72))
      const length = k * (25 + thrust * (16 + 4 * Math.cos(t * 23 + id)))
      trail(engine, rear(t, length), 3.6 * k, 2.45 * thrust, white)
      trail(engine, rear(t, length * 1.36), 7 * k, 1.73 * thrust, flame)
      flare(engine, 28 * k, (1.24 + 1.6 * thrust) * glow, flame)
      flare(head, 8 * k, 1.18, hot)
      illuminate(engine, 71 * k)
    }
    // Fixed-time sampling keeps trails in the same place on slow clients.
    const interval = 0.156
    for (let n = Math.ceil(Math.max(brake, -t) / interval); n * interval < m.duration; n++) {
      const from = -n * interval
      const age = t - from
      if (age > 3.18) break
      const width = (7.3 + age * 5.9) * k
      const a = rear(from, 17 * m.casing)
      const b = rear(from - interval * 1.17, 17 * m.casing)
      const fade = (1 - smooth(clamp(age / 3.18))) * clamp(age * 7.7) * clamp((-from - brake) * 1.8)
      const wind = age * (4 + 1.6 * Math.cos(id + n))
      a.x += wind
      b.x += wind
      trail(a, b, width, 0.32 * fade, [0.29, 0.224, 0.194], true)
      const h = Math.max(width, (b.y - a.y) * 0.79)
      const center = tracer(a, b, 0.52)
      const heat = clamp(1 - age * 1.78)
      puff(
        center,
        width * 1.18,
        h,
        5.4,
        age,
        key + n,
        0,
        [0.24 + 0.67 * heat, 0.196 + 0.16 * heat, 0.16],
        0.66 * fade,
      )
    }
    if (t >= -brake && t < 0) {
      const u = 1 + t / brake
      const pressure = Math.min(1, u * 15)
      const radius = (16 + 29 * u) * k
      const contact = rear(t, 2.9 * m.casing)
      const ring = (u * 2.4) % 1
      const tint: V = [0.34, 0.77, 1]
      puff(
        contact,
        radius * (0.6 + ring),
        radius * 0.14,
        8,
        u,
        key,
        1.48 * pressure * (1 - ring) * glow,
        tint,
        0,
      )
      puff(contact, radius, radius * 0.16, 4, t * 2, key, 0.57 * pressure * glow, tint, 0)
      flare(contact, (18 + 12 * u) * k, 2.34 * pressure * glow, hot)
      trail(head, rear(t, 8 * k), 5 * k, 1.86 * pressure * glow, hot)
      illuminate(contact, 60 * k)
    }
    if (t >= 0) {
      const p = offset(to, 0, 4 * k, 0)
      if (t < 1.14) {
        const pulse = glow * (1 - smooth(clamp(t / 1.14)))
        const ring = k * (18 + 138 * Math.sqrt(t))
        puff(p, ring, 0.092 * ring, 8, t, key, 1.84 * pulse, [0.48, 0.81, 1], 0)
        if (t < 0.49) {
          const flash = glow * (1 - t / 0.49)
          puff(p, 64 * k, 24 * k, 4, t * 4, key, 1.18 * flash, blue, 0)
          flare(p, 100 * k, 5.8 * flash, [0.68, 0.89, 1])
          illuminate(p, 274 * k * flash)
        }
      }
      const burn = Math.max(0, t - 0.12)
      if (burn > 0) fire(to, burn, key, (m.primary ? 44 : 33) * k, dim ? 0.64 : 1.19, 10)
      if (t < 2.8) {
        for (let n = 0; n < 7; n++) {
          const s = sparks[(id * 7 + n) % sparks.length]
          const r = k * (4 + 49 * (1 - Math.exp(-t * 1.64)))
          dust(offset(to, r * s.x, 1 + r * 0.09, r * s.z), t, key + n, r * 0.56, 0.82 * (1 - t / 2.8))
        }
      }
    }
    reach = 2700
  }
  function rocket(
    a: Direction,
    b: Direction,
    age: number,
    duration: number,
    index: number,
    gun = false,
    scale = 1,
    cliff = 0,
  ) {
    if (age < 0 || age > duration + 5.8) return
    const arc = gun ? 0 : cliff ? 6 + (index % 4) * 4 : Math.min(37, duration * 9.2)
    const flight = (t: number) => tracer(a, b, clamp(t / duration), arc)
    if (age < duration) {
      const p = flight(age)
      trail(
        flight(age - (gun ? 0.089 : 0.062)),
        p,
        (gun ? 0.46 : 1.248) * scale,
        gun ? 1.7 : 2.34,
        gun ? amber : white,
      )
      flare(p, (gun ? 4.2 : 12.9) * scale, gun ? 1.71 : 2.52, gun ? amber : flame)
      if (cliff && age < 0.78) {
        const kick = clamp(1 - age / 0.78)
        const port = flight(0.037)
        flare(port, 59, 2.85 * kick, amber)
        puff(port, 6 + 16 * age, 5 + 10 * age, 1, age, index, 0.96 * kick, white, 0.85 * kick)
        illuminate(port, 95 * kick)
      }
      if (gun) {
        const t = 0.107
        if (age > t) trail(flight(age - t - 0.1), flight(age - t), 0.47 * scale, 1.7, amber)
        if (age < 0.23) {
          flare(a, 9, 2.13)
          illuminate(a, 38 * (1 - age / 0.23))
          // The far gun is an amber dash; close up show the gas spilling
          // over the muzzle brake as the mount recoils.
          const q = flight(0.014)
          puff(
            q,
            1.5 + age * 12,
            1.2 + age * 11,
            1,
            age * 2,
            index,
            1.63,
            white,
            0.78 * (1 - age / 0.23),
          )
        }
      } else illuminate(p, 38 * scale)
    }
    if (!gun && age < duration + 2.1) {
      const m = Math.min(0.51, duration / 5)
      for (let j = 0; j * m < duration; j++) {
        if (j * m >= age) break
        const u = flight((j - 0.09) * m),
          v = flight(Math.min((j + 1.09) * m, age))
        const dt = age - j * m
        const tint = (cliff ? 0.25 : 0.37) + (cliff ? 0.11 : 0.38) * (1 - dark)
        const width = cliff ? 0.74 + dt * 1.25 : 1.51 + dt * 1.67
        trail(
          u,
          v,
          scale * width,
          (cliff ? 0.45 : 0.624) * (1 - clamp(dt / 3.6)),
          [tint, tint * 0.84, tint * 0.74],
          true,
        )
      }
    }
    if (!cliff && age >= duration) {
      const t = age - duration
      if (gun) {
        if (t < 0.281) wall(b, 13 + t * 19, t * 8 + index)
        if (t < 0.54) flare(b, 34, (0.54 - t) * 3, blue)
      } else {
        if (t < 0.38) wall(b, 24 * scale + t * 28, 4 * t + index)
        fire(b, t, index, (13 + 7 * Math.abs(Math.sin(index * 3.47))) * scale, 1, 6)
      }
    }
  }
  return {
    lights,
    begin,
    finish,
    illuminate,
    puff,
    contact,
    wall,
    fire,
    flare,
    dust,
    trail,
    rocket,
    penetration,
    blaze,
    duel,
    breach,
  }
}
export type Fire = ReturnType<typeof ordnance>
