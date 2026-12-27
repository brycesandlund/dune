// Same eight directions and sprint bit as the keyboard and network input.
// The center dead zone absorbs a resting thumb. Each diagonal covers 45°.
export function stickDirection(x: number, y: number, radius: number) {
  const distance = Math.hypot(x, y)
  const scale = Math.min(1, radius / Math.max(1, distance))
  const walking = distance > radius * 0.21
  const threshold = distance * Math.sin(Math.PI / 8)
  return {
    x: Math.round(x * scale),
    y: Math.round(y * scale),
    right: walking && x > threshold,
    left: walking && x < -threshold,
    up: walking && -y > threshold,
    down: walking && y > threshold,
    sprint: walking && -y > radius * 0.87,
  }
}
