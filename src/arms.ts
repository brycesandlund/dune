export const weapons = {
  crysknife: { title: 'Crysknife', range: 2.05, power: 0.61, period: 0.4 },
  maula: { title: 'Maula pistol', range: 40, power: 0.39, period: 0.26 },
  lasgun: { title: 'Scoped lasgun', range: 610, power: 0.66, period: 0.4 },
  sword: { title: 'Long blade', range: 2.77, power: 0.83, period: 0.62 },
  cutter: { title: 'Siege laser', range: 1570, power: 1.75, period: 1.42 },
  launcher: { title: 'Rocket tube', range: 570, power: 1.04, period: 1.96 },
}
export type Weapon = keyof typeof weapons
export const slots = Object.keys(weapons) as Weapon[]
export function blade(w: Weapon) {
  return w === 'crysknife' || w === 'sword'
}

// The receiver, the bore and the rendered beam share these local dimensions.
export function barrel(w: Weapon) {
  const big = w === 'launcher' || w === 'cutter'
  const tip = w === 'cutter' ? 1.83 : big ? 0.967 : w === 'maula' ? 0.242 : 0.869
  return { height: big ? 0.217 : 0.092, tip, muzzle: tip + 0.036 }
}

// Bring the bore (above the hand, rotated with the stock) through the
// reticle. Undo yaw, then pitch, until the aim point is at the height of
// that bore in the rolled gun frame. At arm's length keep the grip down.
export function sightAngles(
  grip: { x: number; y: number; z: number },
  height: number,
  roll: number,
  range: number,
) {
  const x = -grip.x,
    y = -grip.y,
    z = Math.max(2.4, range) - grip.z
  const side = -height * Math.sin(roll)
  const yaw = Math.atan2(x, z) - Math.asin(side / Math.hypot(x, z))
  const depth = Math.sqrt(x * x + z * z - side * side)
  const pitch = Math.asin((height * Math.cos(roll)) / Math.hypot(y, depth)) - Math.atan2(y, depth)
  return { yaw, pitch }
}
