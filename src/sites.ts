import { cellSeed, rand } from './geography.ts'

// One weather station per district. An approachable first station sits
// on the starting ridge. Use the same positions to verify finds on save.
export function station(seed: number, i: number, j: number) {
  const rng = rand(cellSeed(seed ^ 5892, i, j))
  if (i === 0 && j === 0) return { x: 8 + Math.round(6 * rng()), z: 122 + Math.round(8 * rng()) }
  return { x: i * 440 + Math.round(rng() * 260 - 130), z: j * 440 + Math.round(rng() * 260 - 130) }
}
export const reserve = 0.35
