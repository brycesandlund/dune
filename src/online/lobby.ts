import './online.css'
import { Channel } from './channel.ts'
import { MAX_SEED, type Profile } from './protocol.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function worldLink(seed: number) {
  const link = new URL(location.pathname, location.href)
  link.searchParams.set('seed', String(seed))
  return link.href
}
export function countdown(ms: number) {
  const s = Math.ceil(ms / 1000)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
export async function copyLink(seed: number) {
  const link = worldLink(seed)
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

export function lobby(params: URLSearchParams) {
  return new Promise<Channel>((resolve) => {
    const root = get('lobby'),
      form = get<HTMLFormElement>('joinWorld')
    const input = get<HTMLInputElement>('worldSeed'),
      join = get<HTMLButtonElement>('join')
    const status = get('joinStatus'),
      past = get('returning')
    const recent = get<HTMLDialogElement>('worlds'),
      list = get('worldChoices')
    const backup = get<HTMLDialogElement>('backup'),
      secret = get('secret')
    const recovery = get<HTMLButtonElement>('recovery'),
      keyStatus = get('keyStatus')
    const keyInput = get<HTMLInputElement>('privateKey'),
      generate = get<HTMLButtonElement>('generateKey')
    const random = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
    let worlds: Profile['worlds'] = []
    let loading = false,
      available = false
    root.hidden = false
    function refresh() {
      status.textContent = ''
      const number = Number(input.value)
      const valid = /^\d{1,10}$/.test(input.value) && number <= MAX_SEED
      input.setCustomValidity(valid ? '' : 'Enter a number from 0 to 4294967295.')
      const old = valid && worlds.find((w) => w.seed === number)
      get('chooseTraveller').hidden = !!old
      past.hidden = !old
      join.querySelector('span')!.textContent = old ? 'Continue' : 'Join world'
      if (old) {
        past.querySelector('strong')!.textContent = old.name
        past.querySelector('small')!.textContent = old.down
          ? 'Awaiting revival  ·  ' + countdown(old.left)
          : old.sex
      }
    }
    function show(data: Profile) {
      worlds = data.worlds
      get('recent').hidden = !worlds.length
      list.replaceChildren()
      for (const world of worlds) {
        const b = document.createElement('button')
        const label = document.createElement('span')
        label.textContent = world.name
        const id = document.createElement('span')
        id.className = 'mono'
        id.textContent = String(world.seed)
        b.append(label, id)
        if (world.down) label.append('  ·  ' + countdown(world.left))
        b.onclick = () => {
          input.value = String(world.seed)
          refresh()
          recent.close()
        }
        list.append(b)
      }
      input.value = params.get('seed') ?? String(worlds[0]?.seed ?? random())
      refresh()
      available = true
      join.disabled = recovery.disabled = false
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
    get('recent').onclick = () => recent.showModal()
    recent.querySelector('button')!.onclick = () => recent.close()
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
    input.oninput = refresh
    input.onfocus = () => input.select()
    get('reroll').onclick = () => {
      input.value = random()
      refresh()
    }
    get('copySeed').onclick = async () => {
      if (input.reportValidity()) status.textContent = await copyLink(Number(input.value))
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (!available) {
        load()
        return
      }
      if (loading) return
      const seed = Number(input.value)
      const sex = new FormData(form).get('traveller') === 'woman' ? 'woman' : 'man'
      loading = true
      form.inert = recovery.disabled = true
      status.textContent = 'Joining world…'
      try {
        const channel = await Channel.open(seed, sex)
        const url = new URL(location.href)
        url.searchParams.set('seed', String(seed))
        history.replaceState(null, '', url)
        root.remove()
        resolve(channel)
      } catch (error) {
        status.textContent = (error as Error).message
        loading = false
        form.inert = recovery.disabled = false
      }
    }
  })
}
