// Preserve aspect ratio. Presets name the 16:9 resolution; Native follows
// the current window in backing pixels. Only Auto changes with frame time.
export const MAX_HEIGHT = 4320
// A fixed render height more than quadruples the work on a wide phone
// when it rotates. Keep Auto's pixel budget steady in either orientation.
export function autoLimits(touch: boolean, width: number, height: number, quality = 'high') {
  if (!touch && quality === 'low') return { min: 360, initial: 540, max: 720 }
  if (!touch && quality === 'medium') return { min: 450, initial: 900, max: 1080 }
  if (!touch) return { min: 540, initial: 1440, max: MAX_HEIGHT }
  const rows = (pixels: number) =>
    Math.max(1, Math.round(Math.sqrt((pixels * Math.max(height, 1)) / Math.max(width, 1))))
  if (quality === 'low') return { min: rows(180000), initial: rows(315000), max: rows(480000) }
  if (quality === 'medium') return { min: rows(260000), initial: rows(540000), max: rows(890000) }
  return { min: rows(390000), initial: rows(890000), max: rows(1550000) }
}
export function renderSize(
  mode: string,
  width: number,
  height: number,
  dpr: number,
  autoHeight: number,
  maxSide: number,
) {
  const aspect = width / Math.max(1, height)
  const native = height * dpr
  const requested = mode === 'native' ? native : Number(mode) || Math.min(autoHeight, native)
  const h = Math.max(
    1,
    Math.floor(
      Math.min(
        requested,
        maxSide,
        maxSide / Math.max(aspect, 0.01),
        Math.sqrt((7680 * 4320) / Math.max(aspect, 0.01)),
      ),
    ),
  )
  return { width: Math.min(maxSide, Math.max(1, Math.round(h * aspect))), height: h }
}
