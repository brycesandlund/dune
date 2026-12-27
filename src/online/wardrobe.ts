import { clothDye } from '../people/dyes.ts'
import {
  appearanceName,
  cleanName,
  generateName,
  restoredName,
  travellerName,
  validAppearance,
} from '../people/names.ts'
import type { Appearance, Entry, Sex } from './protocol.ts'
import './wardrobe.css'

const fabrics = [
  'Linen',
  'Indigo',
  'Madder',
  'Umber',
  'Obsidian',
  'Ochre',
  'Sage',
  'Sand',
  'Mulberry',
  'Petrol',
  'Clay',
  'Slate',
]
const cuts = ['Classic', 'Long', 'Short', 'Layered']
const trims = ['Tonal', 'Gold braid']
const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const swatch = (outfit: number) =>
  'rgb(' +
  clothDye(outfit)
    .slice(0, 3)
    .map((c) => Math.round(255 * c! ** 0.72))
    .join(' ') +
  ')'
const fabricIndex = (outfit: number) => Math.floor((outfit % 48) / 4)
const trimIndex = (outfit: number) => Math.floor(outfit / 48)

export function wardrobe(join: HTMLFormElement) {
  const dialog = byId<HTMLDialogElement>('wardrobe')
  const form = byId<HTMLFormElement>('dressTraveller')
  const card = byId<HTMLButtonElement>('tailor')
  const name = byId<HTMLInputElement>('chosenName')
  const generate = byId<HTMLButtonElement>('generateNames')
  const prompt = byId<HTMLInputElement>('nameIdea')
  const canvas = dialog.querySelector('canvas')!
  let preview: ReturnType<typeof import('./portrait.ts').portrait> | undefined
  const sex = (): Sex => (new FormData(join).get('traveller') === 'woman' ? 'woman' : 'man')
  const random = crypto.getRandomValues(new Uint32Array(2))
  const names = {
    man: travellerName('man', generateName('man', '', random[0])),
    woman: travellerName('woman', generateName('woman', '', random[0])),
  }
  let outfit = random[1] % 96
  const choose = (): Appearance => ({ name: names[sex()], outfit })
  let draft = 0,
    generation = 0
  function paint() {
    card.querySelector('strong')!.textContent = names[sex()]
    card.querySelector('small')!.textContent = [
      fabrics[fabricIndex(outfit)],
      cuts[outfit % 4],
      trims[trimIndex(outfit)],
    ].join('  ·  ')
    card.querySelector('i')!.style.backgroundColor = swatch(outfit)
  }
  function restore(entry?: Entry) {
    if (entry) {
      const radio = join.querySelector<HTMLInputElement>(
        'input[name="traveller"][value="' + entry.sex + '"]',
      )!
      radio.checked = true
      names[entry.sex] = entry.name
      outfit = entry.outfit
    } else {
      try {
        const look = JSON.parse(localStorage.getItem('dune.traveller') || 'null')
        const savedSex: unknown = look?.sex
        if (savedSex === 'woman' || savedSex === 'man') {
          // Restore both old generated-name profiles and hand-picked names.
          if (validAppearance(look, savedSex)) {
            names[savedSex] = appearanceName(look, savedSex)
            outfit = look.outfit
            join.querySelector<HTMLInputElement>(
              'input[name="traveller"][value="' + savedSex + '"]',
            )!.checked = true
          }
        }
      } catch {}
    }
    paint()
  }
  function remember() {
    try {
      localStorage.setItem('dune.traveller', JSON.stringify({ ...choose(), sex: sex() }))
    } catch {}
  }
  function apply() {
    paint()
    remember()
  }
  byId('chooseTraveller').onchange = apply
  function options(id: string, labels: string[], pick: (i: number) => void) {
    const row = byId(id)
    row.replaceChildren()
    return labels.map((value, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = value
      b.onclick = () => pick(i)
      row.append(b)
      return b
    })
  }
  const dyes = options('fabric', fabrics, (i) => show((draft % 4) + i * 4 + trimIndex(draft) * 48))
  dyes.forEach((b, i) => {
    b.style.backgroundColor = swatch(i * 4)
    b.title = fabrics[i]
  })
  const styles = options('cuts', cuts, (i) => show(draft - (draft % 4) + i))
  const borders = options('trims', trims, (i) => show((draft % 48) + i * 48))
  function select(row: HTMLButtonElement[], index: number) {
    row.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
  }
  function show(outfit: number) {
    draft = outfit
    select(dyes, fabricIndex(draft))
    select(styles, draft % 4)
    select(borders, trimIndex(draft))
    byId('dyeName').textContent = fabrics[fabricIndex(draft)]
    preview?.dress(sex(), draft)
  }
  let draftName = 0,
    round = 0
  name.oninput = () => name.setCustomValidity('')
  function suggest() {
    if (!prompt.value.trim()) return
    draftName = generateName(sex(), prompt.value, round++, draftName)
    name.value = travellerName(sex(), draftName)
    name.setCustomValidity('')
  }
  prompt.oninput = () => {
    round = 0
    generate.disabled = !prompt.value.trim()
  }
  prompt.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault()
      suggest()
    }
  }
  generate.onclick = suggest
  card.onclick = async () => {
    const id = ++generation
    name.value = names[sex()]
    name.setCustomValidity('')
    draftName = restoredName(sex(), name.value)
    prompt.value = ''
    generate.disabled = true
    round = 0
    show(outfit)
    dialog.showModal()
    byId('swatches').scrollTop = 0
    try {
      const { portrait } = await import('./portrait.ts')
      if (id !== generation || !dialog.open) return
      preview = portrait(canvas)
      preview.dress(sex(), draft)
    } catch {
      byId('turnHint').textContent = '3D preview unavailable'
    }
  }
  byId('closeTailor').onclick = () => dialog.close()
  dialog.onclose = () => {
    byId('saveLook').querySelector('span')!.textContent = 'Done'
    byId('turnHint').textContent = 'Drag to rotate'
    generation++
    preview?.dispose()
    preview = undefined
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const chosen = cleanName(name.value)
    if (!chosen) {
      name.setCustomValidity(
        'Use up to 20 letters, numbers, spaces, dots, hyphens, underscores or apostrophes. Start with a letter or number.',
      )
      name.reportValidity()
      return
    }
    names[sex()] = chosen
    outfit = draft
    apply()
    dialog.close()
  }
  paint()
  return {
    restore,
    look: () => ({ sex: sex(), appearance: choose() }),
    async finish() {
      if (!dialog.open) return
      byId('saveLook').querySelector('span')!.textContent = 'Save & enter'
      byId('turnHint').textContent = 'Day 1 has begun'
      await new Promise<void>((done) => dialog.addEventListener('close', () => done(), { once: true }))
    },
    remember,
  }
}
