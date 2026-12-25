// metres on the survey grid. The two hemispheres are separate patches
// of one world. Keep local coordinates small enough to resolve a footstep.
export type Place = { x: number; z: number }
export const south = { x: -32768, z: -6000 }
export const landing = { x: south.x + 94, z: south.z }
export const council = { x: south.x, z: south.z }
export const sura = { x: council.x, z: council.z + 6 }
// Keep hearths off the four open paths into the water court.
export const hearths = Array.from({ length: 8 }, (_, i) => {
  const a = ((i + 0.5) * Math.PI) / 4
  const r = [17, 31, 16, 28, 32, 15, 29, 20][i]
  return { x: r * Math.sin(a), z: r * Math.cos(a), yaw: a }
})
export const trail = { x: -980, z: -3020 }
export const crossing = { x: -5230, z: -3385 }
export const exitSand = { x: -1075, z: 255 }
export const latitude = (x: number, z: number) => -0.983666610188635 * x - 0.18 * z
export const belt = 5260
export const passage = belt + 420
export const inSouth = (p: Place) => latitude(p.x, p.z) > 24000

// Normal velocity falls away inside the permanent storm. Preserve
// tangential motion, so turning back or skirting the front always works.
// Apply this to pilots, walkers and harnesses in prediction as well as
// on the host. Only a sandworm can drive against the pressure ridge.
export function headwind(p: Place & { vx: number; vz: number }) {
  const depth = latitude(p.x, p.z) - belt
  if (depth < 90 || inSouth(p)) return
  const advance = latitude(p.vx, p.vz)
  const limit = Math.max(-3, (310 - depth) * 0.52)
  if (advance <= limit) return
  const push = advance - limit
  p.vx += 0.983666610188635 * push
  p.vz += 0.18 * push
}
export const rangeTo = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.z - q.z)
export function clearPass(x: number, z: number, pad = 0) {
  if (Math.abs(x - south.x) < 520 + pad && Math.abs(z - south.z) < 440 + pad) return true
  // Leave at least one traversable run beyond the mountain passes,
  // whichever seed fills the rest of the planet.
  return x < 820 + pad && x > -6130 - pad && Math.abs(z + 3020 - (x + 980) * 0.086) < 250 + pad
}
export const otherHalls = [
  { x: 1575, z: 1390, turn: -1, level: 5, vault: false, name: 'Sietch Hajar' },
  { x: 620, z: 2720, turn: 1, level: 3, vault: false, name: 'Sietch Mizan' },
]
export function reserveBasin(x: number, z: number) {
  return clearPass(x, z, 375) || otherHalls.some((b) => Math.hypot(b.x - x, b.z - z) < 770)
}
