import type { Defence } from './defence.ts'
import { targetNames } from './reserve.ts'
import { released, type Target } from './journey.ts'
import './field.css'
import { slots, weapons } from './arms.ts'
import { bearingLabel } from './fieldTools.ts'
import { has, award, skills, type Journey, type Skill } from './journey.ts'
import { supplies, burrows, city, under, type Supply } from './landmarks.ts'
import { answer, direction, greeting, type Partner } from './people/lessons.ts'
import type { Person, Point } from './people/patrol.ts'
import type { Player } from './player.ts'
import type { Company } from './people/company.ts'

const $ = (id: string) => document.getElementById(id)!
function add(container: HTMLElement, tag: string, text: string, cls = '') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = cls
  container.append(el)
  return el
}
const northGate = under(burrows[0], 0, -148)
const reserveGate = under(burrows[2], 0, -148)
export function field(
  j: Journey,
  company: Company,
  save: () => void,
  resume: () => void,
  quiet: () => void,
  ignite: (k: Target) => void,
  defence?: Defence,
) {
  const form = $('talk') as HTMLFormElement
  const words = $('words') as HTMLInputElement
  const log = $('exchange')
  const sheet = $('field')
  const threads = new Map<string, HTMLElement[]>()
  let partner: Partner = 'memory'
  let key = ''
  let prior = ''
  let generation = 0
  let waiting: { node: HTMLElement; fallback: string } | undefined
  let checked = false
  let local = false
  function finish(text?: string) {
    if (!waiting) return
    waiting.node.textContent = text || waiting.fallback
    prior = waiting.node.textContent
    waiting = undefined
    log.scrollTop = log.scrollHeight
  }
  const line = (text: string, cls = '') => {
    const p = add(log, 'p', text, cls)
    const messages = threads.get(key)!
    messages.push(p)
    if (messages.length > 12) messages.shift()?.remove()
    log.scrollTop = log.scrollHeight
    if (!cls) prior = text
  }
  const visible = () => !sheet.hidden || !form.hidden || !bay.hidden
  function close(relock = true) {
    if (!visible()) return
    generation++
    finish()
    words.blur()
    company.focus = undefined
    sheet.hidden = form.hidden = bay.hidden = true
    if (relock) resume()
  }
  const bay = $('reserve')
  let armed: Target | undefined
  const dests = Object.keys(targetNames) as Target[]
  function reserve() {
    if (visible() || released(j)) return
    bay.hidden = false
    quiet()
    armed = undefined
    const list = $('destinations')
    const change = (choice: Target) => {
      armed = choice
      $('seals').textContent = targetNames[choice] + ' will be destroyed for the rest of this run.'
      for (const b of list.querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.value === choice))
      $('unseal').hidden = false
    }
    list.replaceChildren()
    $('seals').textContent = 'One charge remains. Choose a location to inspect the order.'
    $('unseal').hidden = true
    for (const [i, k] of dests.entries()) {
      const button = document.createElement('button')
      button.value = k
      add(button, 'small', '0' + (i + 1))
      add(button, 'span', targetNames[k])
      add(button, 'span', '↗')
      button.onclick = () => change(k)
      list.append(button)
    }
  }
  $('cancel').onclick = () => close()
  $('unseal').onclick = () => {
    if (bay.hidden || !armed || released(j)) return
    award(j, 'strike/' + armed)
    save()
    close()
    ignite(armed)
  }
  function notes(p: Player) {
    if (visible()) return close()
    sheet.hidden = false
    quiet()
    const out = $('notes')
    out.replaceChildren()
    const title = (t: string) => add(out, 'h3', t)
    const route = (where: string, pt: Point) => {
      const a = pt.x - p.x,
        b = pt.z - p.z,
        heading = Math.atan2(a, b)
      const row = add(out, 'div', '', 'way')
      const arrow = add(row, 'span', '↑', 'bearing')
      arrow.style.transform = 'rotate(' + (heading - p.yaw) + 'rad)'
      const lost = released(j)
      add(row, 'span', where + (lost && targetNames[lost] === where ? '  ·  Ruins' : ''))
      add(row, 'small', Math.round(Math.hypot(a, b)) + ' m  ·  ' + bearingLabel(heading))
    }
    title('Landmarks')
    route('Broken tower', { x: 226, z: -252 })
    route('Ornithopter', j.flight ?? { x: 210, z: -281 })
    route('Spice field', { x: -124, z: 274 })
    route(burrows[0].name, northGate)
    route(burrows[1].name, under(burrows[1], 0, -148))
    route('Arrakeen', { x: city.x + 520, z: city.z })
    if (has(j, 'vault')) route('Family reserve', reserveGate)
    title('Equipment')
    const items = (Object.keys(supplies) as Supply[]).filter(
      (k) => has(j, k) && !Object.hasOwn(weapons, k),
    )
    add(
      out,
      'p',
      items.length
        ? items.map((i) => supplies[i]).join('  ·  ')
        : 'Look for the glow of a field case near wrecks and machinery.',
    )
    const training = (Object.keys(skills) as Skill[]).filter((k) => has(j, k))
    if (training.length) {
      title('Training')
      add(out, 'p', training.map((k) => skills[k]).join('  ·  '))
    }
    if (j.marks.some((k) => Object.hasOwn(weapons, k))) {
      title('Weapons')
      for (const [i, w] of slots.entries())
        if (has(j, w)) {
          const row = add(out, 'div', i + 1 + '  ·  ' + weapons[w].title, 'way')
          add(row, 'small', j.equipped === w ? 'DRAWN' : weapons[w].range + ' m')
        }
    }
    title('In the field')
    add(out, 'p', 'Travel by night. Orange flags hold water. Use E to talk or collect supplies.')
    if (has(j, 'step'))
      add(out, 'p', 'Hold C to break your rhythm. Jumping and shields still draw worms.')
    if (has(j, 'shield')) add(out, 'p', 'H switches the shield. Keep it off on deep sand.')
    if (has(j, 'memory')) add(out, 'p', 'Enter calls ancestral memory when nobody is within earshot.')
  }
  function talk(person?: Person) {
    if (visible()) return
    // Default games never send conversation text to the host.
    if (!checked) {
      checked = true
      void fetch('/api/dialogue', { method: 'HEAD', cache: 'no-store' })
        .then((r) => {
          local = r.ok && r.headers.get('X-Dialogue') === 'local'
        })
        .catch(() => {})
    }
    key = person?.post.id ?? 'memory'
    partner = person?.post.role ?? 'memory'
    company.focus = person
    form.hidden = false
    quiet()
    $('speaker').textContent = person?.label ?? 'Ancestral memory'
    words.value = ''
    words.placeholder = partner === 'guard' ? 'V: Drop your weapon' : 'Speak…'
    if (!threads.has(key)) threads.set(key, [])
    log.replaceChildren(...threads.get(key)!)
    const watch = !!person && defence?.allies.includes(person) && defence.state === 'waiting'
    if (watch) words.placeholder = 'Ask for their help…'
    if (!log.childElementCount)
      line(
        watch
          ? 'Two columns are coming. If they hold the line between the lamps for seven seconds, our families have no way out. Will you stand with us?'
          : greeting(partner, j),
      )
    else {
      prior = threads.get(key)!.findLast((n) => !n.className)?.textContent ?? ''
      log.scrollTop = log.scrollHeight
    }
    words.focus({ preventScroll: true })
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const raw = words.value.trim()
    if (!raw) {
      close()
      return
    }
    finish()
    const token = ++generation
    const history = local
      ? threads
          .get(key)!
          .filter((n) => n.className !== 'lesson')
          .slice(-6)
          .map((n) =>
            ((n.className === 'you' ? 'Traveler: ' : 'Speaker: ') + n.textContent).slice(0, 280),
          )
      : []
    line(raw, 'you')
    words.value = ''
    const voice = /^v\s*:\s*(.*)/i.exec(raw)
    const person = company.focus
    if (voice) {
      if (!has(j, 'voice')) return line('You cannot find the register. Seek Sister Elya.')
      if (!person) return line('There is nobody here to hear you.')
      if (
        person.local &&
        person.post.role !== 'scout' &&
        person.post.role !== 'artisan' &&
        person.post.role !== 'keeper'
      )
        return line('Your teacher hears the change in your breath and resists.')
      const order = direction(voice[1])
      if (!order) return line('The command slips away. Use a direct order.')
      person.order = order === 'drop' ? 'halt' : order
      person.orderTime = 16
      person.disarmed ||= order === 'drop'
      person.stunned = order === 'leave' || order === 'follow' ? 0 : 16
      person.alert = 0
      line(
        {
          drop: 'The weapon falls.',
          follow: 'They fall in behind you.',
          leave: 'They turn and run.',
          halt: 'They go still.',
        }[order],
        'lesson',
      )
      return
    }
    if (person) {
      const reply = defence?.enlist(person, raw)
      if (reply) {
        line(reply)
        if (defence?.joined) line('Three defenders rallied  ·  Esc to fight', 'lesson')
        return
      }
    }
    if (partner === 'guard') return line('Leave this area.')
    const response = answer(partner, raw, j, prior)
    line(response.words)
    const learn = response.teach
    if (learn) {
      award(j, learn)
      line(skills[learn] + ' learned', 'lesson')
      save()
    }
    // Never replace a concrete lesson, warning or control with improvised
    // text. Superseded responses cannot cross conversations.
    if (!local || (!response.conversational && partner !== 'memory')) return
    const node = threads.get(key)!.at(-1)!
    waiting = { node, fallback: response.words }
    node.textContent = '…'
    void fetch('/api/dialogue', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ partner, raw, history }),
    })
      .then(async (r) => (r.ok && r.status !== 204 ? r.json() : null))
      .catch(() => null)
      .then((data) => {
        if (generation === token) finish(data?.words)
      })
  }
  $('endTalk').onclick = sheet.querySelector('button')!.onclick = () => close()
  return {
    visible,
    close,
    notes,
    talk,
    reserve,
    key: (e: KeyboardEvent) => {
      if (!visible()) return false
      if (!bay.hidden && /^Digit[1-3]$/.test(e.code))
        bay.querySelectorAll('button')[Number(e.code.slice(-1))]?.click()
      if (!bay.hidden && e.code === 'Enter' && !e.repeat) {
        e.preventDefault()
        $('unseal').click()
      }
      if (e.code === 'Escape' || e.code === 'Tab') {
        e.preventDefault()
        close()
      }
      return true
    },
  }
}
