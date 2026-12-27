import './online.css'
import { wardrobe } from './wardrobe.ts'
import { lobbyMusic } from '../music/lobby.ts'
import { Channel, WorldChanged } from './channel.ts'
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

export function lobby(params: URLSearchParams, level: number, canManage: boolean) {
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
    const fresh = get<HTMLButtonElement>('freshWorld')
    const archive = get<HTMLDialogElement>('archiveWorld')
    const confirm = get<HTMLButtonElement>('confirmArchive')
    const invite = get('inviteParty')
    let launching = false
    let theme: ReturnType<typeof lobbyMusic> | undefined
    let stage: Profile['stage']
    let loading = false,
      available = false
    root.hidden = false
    function refresh(data: Profile, keepLook = false) {
      seed = data.current
      stage = data.stage
      status.textContent = ''
      const old = data.worlds[0]
      if (old || !keepLook) clothes.restore(old)
      get('chooseTraveller').hidden = !!old
      past.hidden = !old
      fresh.hidden = !canManage || data.stage !== 'live'
      get('joinLead').textContent =
        data.stage === 'live'
          ? 'Join your party in the shared desert.'
          : data.stage === 'gathering'
            ? 'Your party is gathering for Day 1.'
            : 'Gather your party before Day 1 begins.'
      join.querySelector('span')!.textContent = old
        ? 'Continue'
        : canManage && !data.stage
          ? 'New world'
          : 'Join world'
      if (old) {
        past.querySelector('strong')!.textContent = old.sex === 'woman' ? 'Woman' : 'Man'
        past.querySelector('small')!.textContent = old.down
          ? 'Awaiting revival  ·  ' + countdown(old.left)
          : 'Returning'
      }
    }
    function show(data: Profile, keepLook = false) {
      theme ??= lobbyMusic(get<HTMLButtonElement>('lobbyMusic'), level)
      refresh(data, keepLook)
      const party = partyInvite(seed)
      available = true
      join.disabled = recovery.disabled = false
      if (party && !data.worlds.length) {
        form.querySelector<HTMLInputElement>('input[name="traveller"][value="' + party + '"]')!.checked =
          true
        get('chooseTraveller').dispatchEvent(new Event('change'))
        form.requestSubmit()
      }
    }
    function load(keepLook = false, message = '') {
      available = false
      join.disabled = recovery.disabled = fresh.hidden = true
      status.textContent = 'Connecting…'
      request<Profile>()
        .then((data) => {
          show(data, keepLook)
          if (!loading) status.textContent = message
        })
        .catch(() => {
          status.textContent = 'World server unavailable.'
          join.querySelector('span')!.textContent = 'Reconnect'
          join.disabled = false
        })
    }
    load()
    fresh.onclick = () => archive.showModal()
    get('closeArchive').onclick = get('cancelArchive').onclick = () => archive.close()
    confirm.onclick = async () => {
      if (loading || fresh.hidden) return
      loading = confirm.disabled = form.inert = recovery.disabled = true
      archive.close()
      status.textContent = 'Opening a new lobby…'
      try {
        const data = await request<Profile>('/fresh', { current: seed })
        refresh(data, true)
      } catch {
        // If the reply was lost or someone already switched, find the
        // current lobby instead of submitting a second archive request.
        load(true, 'The lobby has been refreshed. Check the world before continuing.')
        return
      } finally {
        loading = confirm.disabled = form.inert = false
        recovery.disabled = !available
      }
      form.requestSubmit()
    }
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
    function showGathering(active: boolean) {
      gathering.hidden = get('waitingActions').hidden = !active
      get('arrival').hidden = get('arrivalActions').hidden = active
      form.inert = false
      status.textContent = ''
    }
    function launch() {
      launching = true
      get('groupMessage').textContent = 'Opening the desert…'
      form.inert = true
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (!available) {
        load()
        return
      }
      if (loading) return
      loading = true
      form.inert = recovery.disabled = true
      status.textContent = 'Joining world…'
      try {
        launching = false
        // Someone else can start Day 1 while the Mac is still on its
        // original New world screen. Never silently turn that into Join.
        if (canManage && !stage) {
          const current = await request<Profile>()
          if (current.stage === 'live') {
            refresh(current, true)
            form.inert = loading = recovery.disabled = false
            archive.showModal()
            return
          }
          seed = current.current
        }
        const channel = await Channel.open(seed, {
          look: clothes.look,
          async finish() {
            launch()
            await clothes.finish()
          },
          waiting({ host, count }, begin, leave) {
            if (launching) return
            showGathering(true)
            get('groupSeed').textContent = 'Dune World'
            get('groupTitle').textContent = host ? 'Start world?' : 'Gathering'
            get('groupMessage').textContent = host
              ? 'Invite your group or set out alone. Day 1 begins in the morning.'
              : 'Waiting for the host to start Day 1.'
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
              launch()
              begin()
            }
            get('backSeed').onclick = leave
            invite.onclick = async () => {
              invite.textContent = (await copyLink()) || 'Copy invite'
            }
          },
        })
        clothes.remember()
        theme?.stop()
        root.remove()
        resolve(channel)
      } catch (error) {
        showGathering(false)
        invite.textContent = 'Copy invite'
        loading = recovery.disabled = false
        const message = (error as Error).message
        if (error instanceof WorldChanged || launching) load(true, message)
        else status.textContent = message
      }
    }
  })
}
