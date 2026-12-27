import type { Channel } from './channel.ts'
import { copyLink, countdown, followParty } from './lobby.ts'
import type { Cause } from './protocol.ts'
import type { Player } from '../player.ts'

const el = (id: string) => document.getElementById(id)!
const causes: Record<Cause, string> = {
  crash: 'Lost in a crash',
  worm: 'Engulfed',
  thirst: 'Dehydrated',
  combat: 'Fell in battle',
  fall: 'Hard fall',
  blast: 'Caught in the blast',
  'water of life': 'Poisoned',
}
export function presence(
  channel: Channel,
  p: Player,
  canTest: boolean,
  quiet: () => void,
  resume: () => void,
) {
  const { identity } = channel
  const chat = el('speak') as HTMLFormElement,
    messages = el('voices'),
    words = chat.querySelector('input')!
  const panel = el('casualty'),
    status = el('saveAlert'),
    paused = el('paused'),
    enter = el('enter') as HTMLButtonElement
  const worldPause = el('worldPause')
  worldPause.onclick = () => channel.setPaused(!channel.latest.paused)
  let frozen = false,
    alone = false
  const label = el('identity')
  label.textContent = channel.practice || channel.visit ? 'Campaign visit   ·   Unsaved' : identity.name
  label.hidden = false
  document.body.classList.add('multiplayer')
  el('presence').hidden = el('nearby').hidden = false
  el('leave').onclick = () => {
    channel.close()
    const url = new URL(location.href)
    url.searchParams.delete('campaign')
    url.searchParams.delete('at')
    url.searchParams.delete('stream')
    url.searchParams.delete('seed')
    location.replace(url)
  }
  const restart = el('restartLife')
  const respawn = el('respawn') as HTMLButtonElement
  const confirm = el('confirmRespawn')
  const cancel = el('keepWaiting')
  function choose(ask: boolean) {
    respawn.hidden = ask
    confirm.hidden = !ask
    if (ask) cancel.focus()
  }
  respawn.onclick = () => choose(true)
  cancel.onclick = () => choose(false)
  el('startOver').onclick = () => {
    choose(false)
    channel.respawn()
  }
  let lastLife = identity.id
  const nextWorld = el('newWorld') as HTMLButtonElement
  nextWorld.onclick = async () => {
    const destination = channel.nextSeed
    if (destination === undefined || nextWorld.hidden) return
    nextWorld.disabled = true
    try {
      await followParty(destination, identity.sex)
    } catch {
      nextWorld.disabled = false
      status.hidden = false
      status.textContent = 'Could not switch worlds. Check your connection or refresh.'
    }
  }
  const share = el('share').querySelector('span')!
  const shareLabel = () => (channel.latest.self.down ? 'Copy rescue link' : 'Copy invite')
  let reset: number
  el('share').onclick = async () => {
    const result = await copyLink()
    if (!result) return
    share.textContent = 'Link copied'
    clearTimeout(reset)
    reset = window.setTimeout(() => (share.textContent = shareLabel()), 2600)
  }
  const typing = () => !chat.hidden
  function open() {
    if (!channel.online || channel.latest.paused) return
    chat.hidden = false
    quiet()
    words.focus()
  }
  el('speakMenu').onclick = open
  el('closeChat').onclick = () => close()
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
      channel.latest.paused ||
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
  // Only the server can confirm that a downed traveller is within reach.
  function rescue() {
    const id = channel.latest.self.rescue
    if (!id) return
    const name = channel.ledger.beacons.find((b) => b.id === id)?.name ?? 'traveller'
    return { label: 'Revive ' + name, run: () => channel.act({ kind: 'revive', id }) }
  }
  let down = false,
    ended = '',
    nextSeed: number | undefined,
    online: boolean | undefined
  let timer = ''
  function update(playing: boolean, pause: () => void, cinematic = false) {
    const current = channel.latest.self.down
    const automatic = !!channel.latest.menuPaused
    const stopped = !!channel.latest.paused && !automatic
    worldPause.hidden =
      automatic || !channel.online || !channel.latest.canPause || !!channel.practice || !!channel.visit
    if (playing && (stopped || !channel.online || (current && !cinematic))) {
      pause()
      paused.hidden = true
    }
    const destination = channel.online || channel.ended ? channel.nextSeed : undefined
    if (
      stopped !== frozen ||
      automatic !== alone ||
      channel.ended !== ended ||
      channel.online !== online ||
      !!current !== down ||
      nextSeed !== destination
    ) {
      frozen = stopped
      alone = automatic
      worldPause.textContent = frozen ? 'Resume world' : 'Pause world'
      worldPause.setAttribute('aria-pressed', String(frozen))
      el('worldFrozen').hidden = !channel.online || !frozen || !worldPause.hidden
      const wasDown = down
      down = !!current
      ended = channel.ended
      online = channel.online
      nextSeed = destination
      const regroup = nextSeed !== undefined
      nextWorld.hidden = !regroup
      el('partyInvite').hidden = !regroup
      el('revivalHelp').hidden = regroup
      el('revivalClock').hidden = el('partyRescue').hidden = !!ended

      if (channel.moved) {
        nextWorld.querySelector('span')!.textContent = 'Join new world'
        el('partyInvite').hidden = true
      }
      panel.querySelector('h2')!.textContent = channel.moved
        ? 'New world'
        : ended
          ? 'Life ended'
          : regroup
            ? 'Party down'
            : 'Awaiting revival'
      share.textContent = shareLabel()
      if (down || !online || frozen) {
        close(false)
      }
      status.hidden = online
      status.textContent = ended || 'Connection interrupted. Rejoining…'
      panel.hidden = !regroup && (!down || !!ended)
      enter.hidden = frozen || down || !!ended
      enter.disabled = !online || frozen
      document.body.classList.toggle('ended', down || !!ended)
      if (current) el('downCause').textContent = causes[current.cause]
      if (wasDown && !down) enter.querySelector('span')!.textContent = 'Resume'
      el('speakMenu').hidden = !online || frozen
      el('diagnostics').hidden = !canTest || down || !online
      paused.hidden = !!current || !online || frozen
      paused.textContent = alone
        ? 'World paused  ·  Resumes if someone joins'
        : wasDown && !down
          ? 'Revived  ·  World live'
          : 'World live  ·  You remain vulnerable'
      el('coordinates').hidden = false
      if (ended) {
        el('leave').textContent = 'Back to lobby'
        el('share').hidden = true
      }
    }
    restart.hidden =
      frozen || !current || !channel.online || !!ended || !!channel.visit || !!channel.practice
    if (restart.hidden && !confirm.hidden) choose(false)
    if (lastLife !== channel.identity.id) {
      lastLife = channel.identity.id
      paused.textContent = 'New life  ·  Back at your starting point'
      enter.querySelector('span')!.textContent = 'Enter desert'
    }
    if (current) {
      if (respawn.disabled !== channel.respawning) {
        respawn.disabled = channel.respawning
        respawn.textContent = channel.respawning ? 'Respawning…' : 'Respawn at starting point'
      }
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
  return { key, hear, rescue, typing, open, close, update }
}
