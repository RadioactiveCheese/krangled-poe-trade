// @vitest-environment happy-dom
import fs from 'node:fs'
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { Host } from '@/web/background/IPC'
import { displayRounding, usePoeninja } from '@/web/background/Prices'
import { createVirtualItem, ItemRarity } from '@/parser/ParsedItem'
import RelatedItems from '@/web/price-check/related-items/RelatedItems.vue'
import threads from '../../fixtures/poeninja-threads-covens.json'

const data = vi.hoisted(() => ({ items: [] as any[], drops: [] as any[] }))

vi.mock('@/web/background/IPC', () => ({ Host: { proxy: vi.fn() } }))
vi.mock('@/web/Config', () => ({ AppConfig: () => ({ realm: 'pc-ggg' }) }))
vi.mock('@/web/background/Leagues', async () => {
  const { shallowRef } = await import('vue')
  return {
    useLeagues: () => ({
      selected: shallowRef({ id: 'Covens', realm: 'pc-ggg', isPopular: true }),
      selectedId: shallowRef('Covens')
    })
  }
})
vi.mock('@/assets/data', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/assets/data')>(),
  get ITEM_DROP () { return data.drops },
  ITEM_BY_REF: (ns: string, name: string) => data.items.filter(item => item.namespace === ns && item.refName === name)
}))

function loadItems (language: string) {
  return fs.readFileSync(`public/data/${language}/items.ndjson`, 'utf8')
    .trim().split('\n').map(line => JSON.parse(line))
}

it.each(['en', 'ru', 'ko', 'cmn-Hant'])('lists every thread with its poe.ninja price (%s)', async (language) => {
  data.items = loadItems(language)
  data.drops = JSON.parse(fs.readFileSync('public/data/item-drop.json', 'utf8'))
  vi.mocked(Host.proxy).mockImplementation(async () => new Response(JSON.stringify({
    itemOverviews: [{ type: threads.type, lines: threads.lines }]
  })))
  vi.useFakeTimers()
  try {
    const prices = usePoeninja()
    prices.queuePricesFetch()
    await vi.waitFor(() => expect(prices.hasPrices.value).toBe(true))

    const info = data.items.find(item => item.refName === 'Ritual Thread')
    const wrapper = mount(RelatedItems, {
      props: { item: createVirtualItem({ info, rarity: ItemRarity.Normal }), clickPosition: 'stash' }
    })
    const rows = wrapper.findAll('.rounded.px-1')
    expect(rows).toHaveLength(threads.lines.length)
    for (const line of threads.lines) {
      const { name } = data.items.find(item => item.refName === line.name)
      const row = rows.find(row => row.text().endsWith(name))
      expect(row?.text(), line.name).toContain(`${displayRounding(line.chaos, true)} chaos`)
    }
    const highlighted = rows.filter(row => row.classes('bg-gray-700'))
    expect(highlighted.map(row => row.text().endsWith(info.name))).toEqual([true])
    wrapper.unmount()
  } finally {
    vi.clearAllTimers()
    vi.useRealTimers()
  }
})
