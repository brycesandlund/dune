import './online.css'
import { wardrobe } from './wardrobe.ts'
import { lobbyMusic } from '../music/lobby.ts'
import { Channel } from './channel.ts'
import { CAPACITY, type Profile, type Sex } from './protocol.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const partyKey = 'dune.partyInvite'
export async function followParty(seed: number, sex: Sex) {
  await request('/new', { next: seed })
  try {
    sessionStorage.setItem(partyKey, seed + '/' + sex)
  } catch {}
  location.replace(location.pathname)
}
function partyInvite(seed: number) {
  try {
    const ticket = sessionStorage.getItem(partyKey)
    sessionStorage.removeItem(partyKey)
    if (ticket === seed + '/man' || ticket === seed + '/woman')
      return ticket.endsWith('/woman') ? 'woman' : 'man'
  } catch {}
}

export function countdown(ms: number) {
  const s = Math.ceil(ms / 1000)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
export async function copyLink() {
  const link = new URL(location.pathname, location.href).href
  try {
    await navigator.clipboard.writeText(link)
    return 'Invitation link copied'
  } catch {
    window.prompt('Copy your invitation link', link)
    return ''
  }
}

async function request<T>(path = '', body?: object): Promise<T> {
  const reply = await fetch('/api/traveller' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!reply.ok) throw Error('Could not connect')
  return reply.json()
}

export function lobby(params: URLSearchParams, level: number) {
  return new Promise<Channel>((resolve) => {
    const root = get('lobby'),
      form = get<HTMLFormElement>('joinWorld')
    const clothes = wardrobe(form)
    let seed: number
    const join = get<HTMLButtonElement>('join')
    if (params.has('seed')) history.replaceState(null, '', location.pathname)
    const status = get('joinStatus'),
      past = get('returning')
    const backup = get<HTMLDialogElement>('backup'),
      secret = get('secret')
    const recovery = get<HTMLButtonElement>('recovery'),
      keyStatus = get('keyStatus')
    const keyInput = get<HTMLInputElement>('privateKey'),
      generate = get<HTMLButtonElement>('generateKey')
    const gathering = get('gathering')
    const start = get<HTMLButtonElement>('startWorld')
    const invite = get('inviteParty')
    let party: Sex | undefined
    let launching = false
    let theme: ReturnType<typeof lobbyMusic> | undefined
    let worlds: Profile['worlds'] = []
    let loading = false,
      available = false
    root.hidden = false
    function refresh() {
      status.textContent = ''
      const old = worlds[0]
      clothes.restore(old)
      get('chooseTraveller').hidden = !!old
      past.hidden = !old
      join.querySelector('span')!.textContent = old ? 'Continue' : 'Join world'
      if (old) {
        past.querySelector('strong')!.textContent = old.sex === 'woman' ? 'Woman' : 'Man'
        past.querySelector('small')!.textContent = old.down
          ? 'Awaiting revival  ·  ' + countdown(old.left)
          : 'Returning'
      }
    }
    function show(data: Profile) {
      worlds = data.worlds
      theme ??= lobbyMusic(get<HTMLButtonElement>('lobbyMusic'), level)
      seed = data.current
      party = partyInvite(seed)
      refresh()
      available = true
      join.disabled = recovery.disabled = false
      if (party) {
        const sex = party
        party = undefined
        if (!worlds.length) {
          form.querySelector<HTMLInputElement>('input[name="traveller"][value="' + sex + '"]')!.checked =
            true
          form.requestSubmit()
        }
      }
    }
    function load() {
      join.disabled = true
      status.textContent = 'Connecting…'
      request<Profile>()
        .then(show)
        .catch(() => {
          status.textContent = 'World server unavailable.'
          join.querySelector('span')!.textContent = 'Reconnect'
          join.disabled = false
        })
    }
    load()
    recovery.onclick = () => backup.showModal()
    backup.querySelector('button')!.onclick = () => backup.close()
    backup.onclose = () => {
      keyInput.value = ''
      keyStatus.textContent = ''
    }
    generate.onclick = async () => {
      generate.disabled = true
      keyStatus.textContent = ''
      try {
        const data = await request<{ key: string }>('/key', {})
        secret.hidden = false
        secret.querySelector('code')!.textContent = data.key
        secret.querySelector('button')!.onclick = async () => {
          try {
            await navigator.clipboard.writeText(data.key)
            keyStatus.textContent = 'Key copied'
          } catch {
            keyStatus.textContent = 'Select and copy the key above.'
          }
        }
      } catch {
        generate.disabled = false
        keyStatus.textContent = 'Could not create a key. Try again.'
      }
    }
    get('recover').onsubmit = async (e) => {
      e.preventDefault()
      const button = backup.querySelector<HTMLButtonElement>('.enter')!
      button.disabled = true
      try {
        const profile = await request<Profile>('/recover', { key: keyInput.value.trim() })
        show(profile)
        secret.hidden = true
        secret.querySelector('code')!.textContent = ''
        secret.querySelector('button')!.onclick = null
        generate.disabled = false
        backup.close()
        status.textContent = 'Travellers restored'
      } catch {
        keyStatus.textContent = 'Could not restore. Check the key and try again.'
      } finally {
        button.disabled = false
      }
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (!available) {
        load()
        return
      }
      if (loading) return

      const sex = new FormData(form).get('traveller') === 'woman' ? 'woman' : 'man'
      loading = true
      form.inert = recovery.disabled = true
      status.textContent = 'Joining world…'
      try {
        launching = false
        const channel = await Channel.open(
          seed,
          sex,
          ({ host, count }, begin, leave) => {
            if (launching) return
            form.hidden = true
            gathering.hidden = false
            get('groupSeed').textContent = 'Dune World'
            get('groupTitle').textContent = host ? 'Start world?' : 'Gathering'
            get('groupMessage').textContent = host
              ? 'Invite your group or set out alone. Day 1 begins in the morning.'
              : 'Waiting for the host to start Day 1. Everyone here will enter together.'
            get('groupCount').textContent =
              count + (count === 1 ? ' traveller' : ' travellers') + ' ready'
            const seats = get('partySeats')
            seats.replaceChildren()
            for (let i = 0; i < CAPACITY; i++) {
              const point = document.createElement('i')
              point.classList.toggle('filled', i < count)
              seats.append(point)
            }
            start.hidden = !host
            start.onclick = () => {
              if (launching) return
              launching = true
              get('groupMessage').textContent = 'Opening the desert…'
              gathering.inert = true
              begin()
            }
            get('backSeed').onclick = leave
            invite.onclick = async () => {
              invite.textContent = (await copyLink()) || 'Copy invite'
            }
          },
          clothes.choose(),
        )
        clothes.remember()
        theme?.stop()
        root.remove()
        resolve(channel)
      } catch (error) {
        gathering.hidden = true
        gathering.inert = form.hidden = false
        invite.textContent = 'Copy invite'
        status.textContent = (error as Error).message
        loading = false
        form.inert = recovery.disabled = false
      }
    }
  })
}
