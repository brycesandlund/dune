import type { Camera } from '@babylonjs/core/Cameras/camera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { clamp, mix, smooth } from '../geography.ts'
import { hookPoint } from '../leviathan.ts'
import { ink, carbon, seam, canvas } from '../people/cloth.ts'
import type { Charge, WormView } from '../worm.ts'
import type { Works } from './scene.ts'
import { Model, rubber, brass, steel, iron, sides, type V, type Paint } from './model.ts'

const polished: Paint = [0.71, 0.676, 0.584]
const rope: Paint = [0.089, 0.065, 0.042, 4]
const ease = (t: number) => smooth(clamp(t))

// Both heads detach at the ferrule. Each curved tooth has a heavy spine,
// a bright ground edge and a narrow barb turned back towards the rider.
export function hookHead(s: number) {
  const m = new Model()
  m.post(iron, 0, 0, 0, 0.019, 0.044, 12, 0.014)
  m.post(brass, 0, 0.018, 0, 0.019, 0.008)
  const sections: V[][] = [
    [0.04, 0, 0.014, 0.013],
    [0.125, 0.008, 0.011, 0.015],
    [0.205, 0.025, 0.009, 0.017],
    [0.247, 0.057, 0.008, 0.023],
    [0.251, 0.088, 0.006, 0.019],
    [0.21, 0.13, 0.0006, 0.001],
  ].map(([y, z, w, d], i) => {
    const x = -s * 0.36 * z,
      a = [0, 0.09, 0.37, 1.06, 1.95, 2.41][i]
    return [
      [x - w, y, z],
      [x, y + Math.sin(a) * d, z - Math.cos(a) * d],
      [x + w, y, z],
      [x, y - Math.sin(a) * d, z + Math.cos(a) * d],
    ]
  })
  m.join([0.475, 0.43, 0.35], sections)
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    const edge = (r: V[]) => [r[1][0], r[1][1] + 0.0018, r[1][2] - 0.001] as V
    m.rail(polished, edge(a), edge(b), i === 5 ? 0.0008 : 0.0018, 6)
  }
  m.rail(steel, [0, 0.096, 0], [-s * 0.006, 0.067, 0.021], 0.006, 5, 0.001)
  return m
}

function grip(s: number, suited: boolean) {
  const m = new Model()
  const sleeve = suited ? carbon : canvas
  const from: V = [s * 0.152, -0.22, -0.325],
    to: V = [s * 0.03, -0.038, -0.048]
  const at = (t: number): V => [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)]
  m.rail(sleeve, from, to, 0.087, 16, 0.054)
  for (let i = 0; i < 10; i++) {
    const f = 0.22 + i * 0.071
    m.rail(
      i === 7 ? ink : i === 8 ? seam : sleeve,
      at(f),
      at(f + 0.058),
      0.095 - 0.033 * f,
      14,
      0.091 - 0.036 * f,
    )
  }
  m.rail(ink, at(0.87), at(1.03), 0.064, 14, 0.051)
  m.oval(carbon, s * 0.019, 0, -0.03, 0.053, 0.08, 0.057, 16)
  m.post(rubber, 0, -0.134, 0, 0.019, 0.271)
  for (let j = 0; j < 17; j++)
    m.post(j === 2 || j === 14 ? brass : iron, 0, -0.133 + 0.016 * j, 0, 0.022, 0.008)
  m.post(steel, 0, 0.11, 0, 0.024, 0.029, 12, 0.02)
  m.post(steel, 0, -0.147, 0, 0.027, 0.024)
  for (let j = 0; j < 4; j++) {
    const y = 0.046 - 0.03 * j
    m.oval(ink, s * 0.042, y, -0.009, 0.025, 0.017, 0.027, 12)
    m.rail(carbon, [s * 0.046, y, 0.008], [-s * 0.024, y + 0.005, 0.034], 0.016, 10)
    m.rail(ink, [-s * 0.024, y + 0.005, 0.034], [-s * 0.038, y + 0.008, -0.006], 0.015, 10)
  }
  m.rail(carbon, [-s * 0.014, -0.015, -0.06], [-s * 0.045, 0.048, -0.015], 0.023, 12)
  m.rail(ink, [-s * 0.045, 0.048, -0.015], [-s * 0.025, 0.069, 0.019], 0.021, 12)
  // Lanyard hanging below the fist.
  m.rail(rope, [0, -0.143, 0], [s * 0.02, -0.257, 0.05], 0.008, 8)
  m.rail(rope, [s * 0.02, -0.257, 0.05], [s * 0.095, -0.45, 0.061], 0.007, 8)
  return m
}

function line(works: Works, camera: Camera, s: number, suited: boolean) {
  const hand = works.instance('hook grip ' + s + suited, () => grip(s, suited))
  const tooth = works.instance('hook head ' + s, () => hookHead(s))
  const cord = Array.from({ length: 8 }, () =>
    works.instance('braided cord', () => {
      const m = new Model()
      m.rail(rope, [0, 0, -0.01], [0, 0, 1.01], 0.007, 9)
      return m
    }),
  )
  const parts = [hand, tooth, ...cord]
  for (const m of parts) m.parent = camera
  function show(visible: boolean) {
    for (const m of parts) m.setEnabled(visible)
  }
  function pose(time: number, w?: Charge, v?: WormView) {
    const h = w?.hooks
    const pull = (h?.roll ?? 0) * s
    const t = (h?.time ?? 0) - (s < 0 ? 0.135 : 0)
    const cast = ease((t - 0.085) / 0.36) * (1 - ease(((h?.exit ?? 0) - 0.44) / 0.79))
    const taut = cast * ease((t - 0.21) / 0.41)
    const punch = Math.sin(Math.PI * clamp(t / 0.43)) ** 2
    const width = Math.min(1, camera.getEngine().getAspectRatio(camera) * 0.88)
    hand.position.set(
      s * (0.342 - punch * 0.081 + pull * 0.067) * width,
      -0.228 + 0.055 * punch + 0.027 * pull - 0.019 * taut + 0.006 * Math.cos(time * 2.2 + s),
      0.512 + 0.154 * punch - 0.036 * pull + 0.01 * Math.cos(time * 2.8 + s),
    )
    hand.rotation.set(
      0.245 + 0.032 * Math.sin(time * 2.31 + s) + taut * 0.834 + punch * 0.64,
      -s * (0.31 + 0.071 * taut),
      s * (0.18 + pull * 0.141),
    )
    const base = Vector3.TransformCoordinates(new Vector3(0, 0.139, 0), hand.computeWorldMatrix(true))
    const view = camera.getViewMatrix()
    const start = Vector3.TransformCoordinates(base, view)
    tooth.position.copyFrom(start)
    tooth.rotation.copyFrom(hand.rotation)
    const extended = cast > 0.001
    for (const piece of cord) piece.setEnabled(extended)
    if (!extended) return
    let end = new Vector3(s * 0.71, -0.51, 3.7)
    if (w && h && v) {
      // Sink into the same animated collar that supports the rider. The
      // anchors stay in world space even as the camera pans between them.
      const a = Math.PI * 0.5 + h.roll * 0.72 + s * Math.min(0.55, 2.73 / v.r)
      const [u, high, d] = hookPoint(a, v.age, v.r, v.lift)
      const ahead = Math.min(v.r * 0.22, 5.2) - d
      const anchor = new Vector3(
        v.x + ahead * v.dx - u * v.dz,
        v.y + high + 0.11,
        v.z + ahead * v.dz + u * v.dx,
      )
      end = Vector3.TransformCoordinates(anchor, view)
    }
    const arc = 4 * cast * (1 - cast)
    Vector3.LerpToRef(start, end, cast, tooth.position)
    tooth.position.y += arc * (0.56 + Math.min(3.2, end.length() * 0.11))
    tooth.position.z += arc * 1.9
    tooth.rotation.x += cast * 2.55
    let last = start
    for (let j = 0; j < cord.length; j++) {
      const f = (j + 1) / cord.length
      const next = Vector3.Lerp(start, tooth.position, f)
      const sag = f * (1 - f)
      next.y -= sag * (0.26 + 0.43 * arc)
      next.x += sag * (0.09 * arc + 0.024 * Math.sin(time * 14 + s + f * 5))
      const segment = next.subtract(last)
      const length = Math.max(0.001, segment.length())
      const width = 1 + f * clamp(end.length() * 0.035)
      const piece = cord[j]
      piece.position.copyFrom(last)
      piece.scaling.set(width, width, length)
      piece.rotation.set(
        -Math.asin(clamp(segment.y / length, -1, 1)),
        Math.atan2(segment.x, segment.z),
        0,
      )
      last = next
    }
  }
  return { show, pose }
}

export function ridingKit(works: Works, camera: Camera) {
  const kits = new Map<boolean, ReturnType<typeof line>[]>()
  let active: ReturnType<typeof line>[] | undefined
  return (show: boolean, suited: boolean, time: number, w?: Charge, v?: WormView) => {
    if (show && !kits.has(suited))
      kits.set(
        suited,
        sides.map((s) => line(works, camera, s, suited)),
      )
    const next = show ? kits.get(suited) : undefined
    if (active !== next) {
      active?.forEach((r) => r.show(false))
      next?.forEach((r) => r.show(true))
      active = next
    }
    active?.forEach((r) => r.pose(time, w, v))
  }
}
