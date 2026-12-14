import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { clamp } from './terrain.ts'

interface Print {
  x: number
  z: number
  yaw: number
  age: number
}
const size = 512,
  pixels = 32
export class Tracks {
  private marks: Print[] = []
  private buffer = new Uint8Array(size * size * 4)
  center = new Vector2()
  texture: RawTexture
  private elapsed = 0
  constructor(scene: Scene) {
    this.texture = RawTexture.CreateRGBATexture(
      this.buffer,
      size,
      size,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    )
  }
  add(x: number, z: number, yaw: number) {
    this.center.set(Math.round(x), Math.round(z))
    this.marks.push({ x, z, yaw, age: 0 })
    if (this.marks.length > 48) this.marks.shift()
    this.paint()
  }
  clear() {
    this.marks = []
    this.paint()
  }
  fade(dt: number, wind: number) {
    if (!this.marks.length) return
    this.elapsed += dt * (0.24 + wind * 0.76)
    if (this.elapsed < 0.42) return
    for (const mark of this.marks) mark.age += this.elapsed
    this.elapsed = 0
    this.marks = this.marks.filter((m) => m.age < 26)
    this.paint()
  }
  private paint() {
    this.buffer.fill(0)
    for (const { x, z, yaw, age } of this.marks) {
      const u = (x - this.center.x) * pixels + size / 2,
        v = (z - this.center.y) * pixels + size / 2
      const s = Math.sin(yaw),
        c = Math.cos(yaw)
      for (let j = Math.max(0, Math.floor(v) - 9); j <= Math.min(size - 1, v + 9); j++)
        for (let i = Math.max(0, Math.floor(u) - 9); i <= Math.min(size - 1, u + 9); i++) {
          const dx = i + 0.5 - u,
            dz = j + 0.5 - v
          const side = dx * c - dz * s,
            forward = dx * s + dz * c
          const r = Math.hypot(side / (forward < 0 ? 2.26 : 2.75), forward / 5.6)
          const k = 4 * (j * size + i),
            strength = 255 * (1 - age / 26)
          this.buffer[k] = Math.max(
            this.buffer[k],
            strength * clamp((1 - r) * 3) * (0.83 + 0.16 * Math.cos(forward * 2.75)),
          )
          this.buffer[k + 1] = Math.max(this.buffer[k + 1], strength * clamp(1 - Math.abs(r - 1.02) * 4))
        }
    }
    this.texture.update(this.buffer)
  }
}
