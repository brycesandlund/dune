// The server admits one local title cue before a world is created. First
// contact retries autoplay on browsers which require a trusted gesture.
export function lobbyMusic(button: HTMLButtonElement, level: number) {
  const media = new Audio()
  const events = new AbortController()
  const opts = { signal: events.signal }
  const label = button.querySelector('span')!
  let enabled = level > 0
  let stopped = false
  function reflect() {
    const active = !media.paused && enabled
    button.ariaLabel = active ? 'Mute lobby music' : 'Play lobby music'
    button.setAttribute('aria-pressed', String(active))
    label.textContent = active ? 'Music on' : 'Play music'
  }
  function attempt() {
    if (enabled && !stopped && media.paused && !document.hidden) void media.play().catch(reflect)
  }
  media.loop = true
  media.volume = level || 0.32
  media.preload = 'none'
  media.src = '/api/music/lobby'
  media.addEventListener('playing', reflect, opts)
  media.addEventListener('pause', reflect, opts)
  media.addEventListener(
    'error',
    () => {
      button.hidden = true
      enabled = false
    },
    opts,
  )
  button.hidden = false
  button.addEventListener(
    'click',
    () => {
      enabled = media.paused
      if (enabled) attempt()
      else media.pause()
      reflect()
    },
    opts,
  )
  const unlock = (e: Event) => {
    if (!button.contains(e.target as Node)) attempt()
  }
  for (const type of ['pointerdown', 'keydown', 'click']) document.addEventListener(type, unlock, opts)
  document.addEventListener(
    'visibilitychange',
    () => (document.hidden ? media.pause() : attempt()),
    opts,
  )
  attempt()
  return {
    stop() {
      stopped = true
      events.abort()
      const start = performance.now(),
        volume = media.volume
      const fade = window.setInterval(() => {
        const remaining = Math.max(0, 1 - (performance.now() - start) / 1300)
        media.volume = volume * remaining
        if (!remaining || media.paused) {
          clearInterval(fade)
          media.pause()
          media.removeAttribute('src')
          media.load()
        }
      }, 40)
    },
  }
}
