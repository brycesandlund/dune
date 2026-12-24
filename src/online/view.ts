import type { Channel } from './channel.ts'
import { copyLink, countdown } from './lobby.ts'
import type { Cause } from './protocol.ts'
import type { Player } from '../player.ts'

const el = (id: string) => document.getElementById(id)!
const causes: Record<Cause, string> = {
  worm: 'Engulfed',
  thirst: 'Dehydrated',
  combat: 'Fell in battle',
  fall: 'Fell from a worm',
  blast: 'Caught in the blast',
  'water of life': 'Poisoned',
}
export function presence(channel: Channel, p: Player, quiet: () => void, resume: () => void) {
  const { identity, seed } = channel
  const chat = el('speak') as HTMLFormElement,
    messages = el('voices'),
    words = chat.querySelector('input')!
  const panel = el('casualty'),
    status = el('saveAlert'),
    paused = el('paused'),
    enter = el('enter') as HTMLButtonElement
  const label = el('identity')
  label.textContent =
    channel.practice || channel.visit
      ? 'Campaign visit   ·   Unsaved'
      : identity.name + '  ·  Seed ' + seed
  label.hidden = false
  document.body.classList.add('multiplayer')
  el('presence').hidden = el('nearby').hidden = false
  el('leave').onclick = () => {
    channel.close()
    const url = new URL(location.href)
    url.searchParams.delete('campaign')
    url.searchParams.delete('at')
    url.searchParams.delete('stream')
    url.searchParams.set('seed', String(seed))
    location.replace(url)
  }
  const share = el('share').querySelector('span')!
  let reset: number
  el('share').onclick = async () => {
    const result = await copyLink(seed)
    if (!result) return
    share.textContent = 'Link copied'
    clearTimeout(reset)
    reset = window.setTimeout(() => (share.textContent = 'Copy invite'), 2600)
  }
  const typing = () => !chat.hidden
  function open() {
    if (!channel.online) return
    chat.hidden = false
    quiet()
    words.focus()
  }
  el('speakMenu').onclick = open
  function close(lock = true) {
    if (!typing()) return
    words.blur()
    words.value = ''
    chat.hidden = true
    if (lock) resume()
  }
  chat.onsubmit = (e) => {
    e.preventDefault()
    const line = words.value.trim()
    if (line) channel.act({ kind: 'say', line })
    close()
  }
  function key(event: KeyboardEvent, available: boolean) {
    if (typing()) {
      if (event.code === 'Escape') {
        event.preventDefault()
        close()
      }
      return true
    }
    if (
      !available ||
      event.repeat ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.code !== 'KeyY'
    )
      return false
    event.preventDefault()
    open()
    return true
  }
  function hear(name: string, text: string) {
    const line = document.createElement('p')
    const who = document.createElement('strong')
    who.textContent = name
    line.append(who, text)
    messages.append(line)
    while (messages.childElementCount > 6) messages.firstElementChild!.remove()
    messages.scrollTop = messages.scrollHeight
    setTimeout(() => line.classList.add('old'), 10000)
  }
  // No roster, nameplates, directions or joining announcements.
  function rescue() {
    const id = channel.latest.self.rescue
    return id ? { label: 'Revive traveller', run: () => channel.act({ kind: 'revive', id }) } : undefined
  }
  let down = false,
    ended = '',
    online: boolean | undefined
  let timer = ''
  function update(playing: boolean, pause: () => void, cinematic = false) {
    const current = channel.latest.self.down
    if (playing && (!channel.online || (current && !cinematic))) {
      pause()
      paused.hidden = true
    }
    if (channel.ended !== ended || channel.online !== online || !!current !== down) {
      const wasDown = down
      down = !!current
      ended = channel.ended
      online = channel.online
      if (down || !online) {
        close(false)
      }
      status.hidden = online
      status.textContent = ended || 'Connection interrupted. Rejoining…'
      panel.hidden = !down || !!ended
      enter.hidden = down || !!ended
      enter.disabled = !online
      document.body.classList.toggle('ended', down)
      if (current) el('downCause').textContent = causes[current.cause]
      if (wasDown && !down) enter.querySelector('span')!.textContent = 'Resume'
      el('speakMenu').hidden = !online
      el('diagnostics').hidden = down || !online
      paused.hidden = !!current || !online
      paused.textContent =
        wasDown && !down ? 'Revived  ·  World live' : 'World live  ·  You remain vulnerable'
      el('coordinates').hidden = false
      if (ended) {
        el('leave').textContent = 'Back to worlds'
        el('share').hidden = true
      }
    }
    if (current) {
      const next = countdown(current.left)
      if (timer !== next) panel.querySelector('time')!.textContent = timer = next
    }
    if (!playing) {
      const coords = el('coordinates')
      const xy = 'X ' + Math.round(p.x) + ' m   ·   Z ' + Math.round(p.z) + ' m'
      if (coords.textContent !== xy) coords.textContent = xy
    }
    return down
  }
  return { key, hear, rescue, typing, close, update }
}
