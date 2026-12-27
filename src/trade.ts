import { balance, wares, unavailable, salvagePay, type Ware } from './market.ts'
import { flaskCount, maxFlasks, shareAmount } from './stores.ts'
import type { Action, Self } from './online/protocol.ts'
import type { Journey } from './journey.ts'
import type { Equipment } from './sites.ts'
import './trade.css'

const get = (id: string) => document.getElementById(id)!
function set(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value
}
const money = (j: Journey) => balance(j).toLocaleString('en') + ' solaris'
const hint = 'Earn ' + salvagePay + ' solaris the first time you salvage gear from a case.'
export function trade(j: Journey, send?: (action: Action) => void) {
  const audience = get('shareWater')
  const market = get('market')
  const list = get('goods')
  let seller = ''
  const catalog = (Object.keys(wares) as Ware[]).map((item) => {
    const { title, cost, details } = wares[item]
    const row = document.createElement('article')
    const name = document.createElement('div')
    const info = document.createElement('small')
    const price = document.createElement('span')
    const button = document.createElement('button')
    name.textContent = title
    info.textContent = details
    name.append(info)
    price.textContent = String(cost)
    button.setAttribute('aria-label', 'Buy ' + title + ' for ' + cost + ' solaris')
    button.onclick = () => {
      if (!market.hidden && seller) send?.({ kind: 'buy', id: seller, item })
    }
    row.append(name, price, button)
    list.append(row)
    return { item, button }
  })
  function shop(kit: Equipment) {
    set(get('marketBalance'), money(j))
    for (const { item, button } of catalog) {
      const reason = unavailable(item, j, kit)
      if (button.disabled !== !!reason) button.disabled = !!reason
      set(button, reason ?? 'Buy')
    }
  }
  function open(id: string, kit: Equipment) {
    seller = id
    market.hidden = false
    list.scrollTop = 0
    set(get('marketReceipt'), hint)
    shop(kit)
    get('marketClose').focus({ preventScroll: true })
  }
  // Reuse each traveller's actual buttons while snapshots arrive. Rebuilding
  // this list on each frame can swallow clicks or move keyboard focus.
  const rows = new Map<string, ReturnType<typeof newRow>>()
  function newRow(id: string) {
    const row = document.createElement('div')
    const name = document.createElement('span')
    const water = document.createElement('button')
    const flask = document.createElement('button')
    water.onclick = () => send?.({ kind: 'share', id, gift: 'water' })
    flask.onclick = () => send?.({ kind: 'share', id, gift: 'flask' })
    row.append(name, water, flask)
    audience.append(row)
    return { row, name, water, flask }
  }
  function share(self: Self, kit: Equipment) {
    const nearby = self.share ?? []
    set(get('packBalance'), money(j))
    set(
      get('packFlasks'),
      (kit.hydration ? Math.round(self.water * 100) + '% water   ·   ' : '') + flaskCount(j),
    )
    set(
      get('waterHint'),
      nearby.length
        ? 'Give up to 20% at a time. You always keep at least 10%.'
        : 'Stand within 3 m of another traveller to share water or a flask.',
    )
    for (const [id, { row }] of rows)
      if (!nearby.some((player) => player.id === id)) {
        row.remove()
        rows.delete(id)
      }
    for (const p of nearby) {
      if (!rows.has(p.id)) rows.set(p.id, newRow(p.id))
      const { name, water, flask } = rows.get(p.id)!
      const amount = Math.round(100 * shareAmount(self.water, p.water / 100))
      set(name, p.name + '  ·  ' + p.water + '%')
      set(water, amount ? 'Give ' + amount + '%' : p.water === 100 ? 'Water full' : 'Water low')
      set(flask, p.flasks === maxFlasks ? 'Flasks full' : 'Give flask')
      const noFlask = !j.flasks || p.flasks >= maxFlasks
      if (water.disabled !== !amount) water.disabled = !amount
      if (flask.disabled !== noFlask) flask.disabled = noFlask
    }
  }
  return { market, open, shop, share }
}
