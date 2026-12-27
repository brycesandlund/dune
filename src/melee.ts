// A point on the blade crosses the sight line as damage lands, part-way
// through the motion. The fist stays below the edge even in a thrust.
export const contact = 0.44
export const punchSeconds = 0.5
type Key = [number, number, number, number, number, number, number]
const rest: Key = [0, 0.247, -0.214, 0.404, 0.87, 0.25, -0.41]
const slash: Key[] = [
  rest,
  [0.18, 0.383, -0.069, 0.345, 0.38, -0.13, -0.77],
  [contact, 0.163, -0.125, 0.526, 1.17, 0.38, -1.24],
  [0.69, -0.159, -0.21, 0.488, 1.84, 0.81, -1.41],
  [0.81, -0.044, -0.269, 0.397, 1.43, 0.69, -0.78],
  [1, ...rest.slice(1)] as Key,
]
const thrust: Key[] = [
  rest,
  [0.22, 0.292, -0.217, 0.282, 1.06, 0.69, -0.46],
  [contact, 0.196, -0.157, 0.595, 1.05, 0.38, -0.19],
  [0.565, 0.163, -0.14, 0.657, 1.09, 0.334, -0.08],
  [0.8, 0.192, -0.195, 0.363, 1.04, 0.359, -0.21],
  [1, ...rest.slice(1)] as Key,
]

// Pull the elbow in and turn the palm down as the knuckles extend.
const jab: Key[] = [
  [0, 0.24, -0.43, 0.31, -0.27, 0.38, -0.28],
  [0.18, 0.215, -0.16, 0.33, -0.21, 0.54, -0.24],
  [contact, 0.009, -0.021, 0.67, -0.09, 1.32, -0.22],
  [0.52, 0.004, -0.026, 0.678, -0.04, 1.37, -0.19],
  [0.79, 0.176, -0.174, 0.37, -0.24, 0.69, -0.32],
  [1, 0.24, -0.43, 0.31, -0.27, 0.38, -0.28],
]
export function punchPose(t: number) {
  return pose(jab, t)
}

// Non-uniform Hermite interpolation carries angular speed through the
// strike, then slows as the elbow folds back into guard.
export function bladePose(t: number, stab: boolean, long: boolean) {
  return pose(stab ? thrust : slash, t, long, stab)
}

function pose(frames: Key[], t: number, long = false, stab = false) {
  const i = frames.findIndex((f, n) => n > 0 && f[0] >= t)
  const a = frames[Math.max(0, i - 2)],
    b = frames[i - 1],
    c = frames[i],
    d = frames[Math.min(i + 1, frames.length - 1)]
  const span = c[0] - b[0]
  const u = (t - b[0]) / span
  function at(axis: number) {
    const m = a === b ? 0 : (c[axis] - a[axis]) / (c[0] - a[0])
    const n = c === d ? 0 : (d[axis] - b[axis]) / (d[0] - b[0])
    return (
      b[axis] + (c[axis] - b[axis]) * u * u * (3 - 2 * u) + u * (1 - u) * span * (m * (1 - u) - n * u)
    )
  }
  return {
    x: at(1),
    y: at(2),
    z: at(3),
    pitch: at(4) + (long ? 0.14 + (stab ? 0.18 * Math.sin(t * Math.PI) ** 2 : 0) : 0),
    roll: at(5) * (long ? (stab ? 0.525 : 0.66) : 1),
    twist: at(6),
  }
}
