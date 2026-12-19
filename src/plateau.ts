// Absolute position of the old court. Preserve save coordinates, the
// eastern gate and the training ground while growing west up the valley.
export const city = { x: -1940, z: 255, radius: 680 }
export const wards = { left: -2700, right: 502, side: 1065, width: 270, depth: 355 }
export function insideValley(x: number, z: number, margin = 0) {
  const u = x - city.x
  return (
    u >= wards.left - margin && u <= wards.right + margin && Math.abs(z - city.z) <= wards.side + margin
  )
}
