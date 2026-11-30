// @vitest-environment happy-dom

import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetched: [] as string[][],
  // One in ten of the 100 cheapest Divine Orb trials asks for x4, as in live Covens results.
  quantity: (id: string) => Number(id.slice(1)) % 10 === 9 ? 4 : 1
}))

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/web/i18n', () => ({ useI18nNs: () => ({ t: (key: string) => key }) }))
vi.mock('@/web/Config', () => ({
  AppConfig: () => ({ showSeller: false, itemHoverTooltip: 'off', accountName: 'me' }),
  poeWebApi: () => 'www.pathofexile.com'
}))
vi.mock('@/web/price-check/trade/common', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getTradeEndpoint: () => 'www.pathofexile.com'
}))

vi.mock('@/web/price-check/trade/pathofexile-trade', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/web/price-check/trade/pathofexile-trade')>()
  return {
    ...actual,
    requestTradeResultList: vi.fn(async () => ({
      id: 'query',
      total: 10000,
      result: Array.from({ length: 100 }, (_, i) => `r${i}`)
    })),
    requestResults: vi.fn(async (_query: string, ids: string[]) => {
      mocks.fetched.push(ids)
      return ids.map(id => ({
        id,
        sacrificeQuantity: mocks.quantity(id),
        priceAmount: Number(id.slice(1)),
        priceCurrency: 'chaos',
        accountName: `seller-${id}`,
        accountStatus: 'online',
        ign: id,
        relativeDate: '',
        isMine: false,
        hasNote: false,
        hasFee: false
      }))
    })
  }
})

import TradeListing from '@/web/price-check/trade/TradeListing.vue'
import { createTradeRequest, matchesUltimatumQuantity, sacrificeQuantityOf } from '@/web/price-check/trade/pathofexile-trade'
import type { FilterNumeric, ItemFilters } from '@/web/price-check/filters/interfaces'

function filters (quantity: FilterNumeric): ItemFilters {
  return reactive({
    searchExact: { baseType: 'Inscribed Ultimatum', baseTypeTrade: 'Inscribed Ultimatum' },
    ultimatum: { quantity },
    trade: { offline: false, onlineInLeague: false, merchantOnly: false, listed: null, currency: null, league: 'Covens', collapseListings: 'api', collapseMerchant: false }
  }) as ItemFilters
}

async function listedIds (itemFilters: ItemFilters) {
  vi.useFakeTimers()
  const wrapper = shallowMount(TradeListing, {
    props: { filters: itemFilters, stats: [], item: { info: { refName: 'Inscribed Ultimatum' } } as never },
    global: { provide: { 'builtin-browser': () => {} } }
  })
  ;(wrapper.vm as unknown as { execSearch: () => void }).execSearch()
  await flushPromises()
  vi.advanceTimersByTime(1000)
  await flushPromises()
  const rows = (wrapper.vm as unknown as { groupedResults: Array<{ id: string } | undefined> }).groupedResults
  return rows.filter(row => row != null).map(row => row!.id)
}

afterEach(() => {
  mocks.fetched.length = 0
  vi.useRealTimers()
})

describe('Inscribed Ultimatum sacrifice quantity', () => {
  it('reads the quantity from the listing\'s Requires Sacrifice property in any language', () => {
    // Property lines from live Covens fetches on www.pathofexile.com and ru.pathofexile.com.
    const item = (values: Array<[string, number]>) => ({ properties: [
      { name: 'Area Level', values: [['83', 0]], displayMode: 0, type: 34 },
      { name: 'Требуется жертвоприношение: {0} {1}', values, displayMode: 3, type: 51 }
    ] }) as never
    expect(sacrificeQuantityOf(item([['Divine Orb', 18], ['x4', 0]]))).toBe(4)
    expect(sacrificeQuantityOf(item([['Сфера соединения', 18], ['x20', 0]]))).toBe(20)
    expect(sacrificeQuantityOf(item([['Mirrorable, Rare Item', 0]]))).toBe(1)
    expect(sacrificeQuantityOf({ properties: [] } as never)).toBeUndefined()
  })

  it('applies the min and max, and ignores a disabled filter', () => {
    const result = (n: number) => ({ sacrificeQuantity: n }) as never
    const f = (q: object) => ({ ultimatum: { quantity: q } }) as never
    expect(matchesUltimatumQuantity(result(4), f({ value: 4, max: 4, disabled: false }))).toBe(true)
    expect(matchesUltimatumQuantity(result(8), f({ value: 4, max: 4, disabled: false }))).toBe(false)
    expect(matchesUltimatumQuantity(result(8), f({ value: 4, max: undefined, disabled: false }))).toBe(true)
    expect(matchesUltimatumQuantity(result(1), f({ value: 4, max: 4, disabled: true }))).toBe(true)
  })

  it('lists only matching quantities and keeps fetching past the cheapest listings to find them', async () => {
    const ids = await listedIds(filters({ value: 4, max: 4, disabled: false }))
    expect(ids).toEqual(['r9', 'r19', 'r29', 'r39', 'r49', 'r59', 'r69', 'r79', 'r89', 'r99'])
    expect(mocks.fetched.flat()).toHaveLength(100)
  })

  it('groups by seller on the trade site only when the filter is off', () => {
    // The site would keep a seller's cheaper x1 trial and hide their matching x4 one.
    const collapse = (disabled: boolean) =>
      createTradeRequest(filters({ value: 4, max: 4, disabled }), []).query.filters.trade_filters?.filters.collapse
    expect(collapse(false)).toBeUndefined()
    expect(collapse(true)).toEqual({ option: 'true' })
  })

  it('lists every quantity when the filter is off', async () => {
    const ids = await listedIds(filters({ value: 4, max: 4, disabled: true }))
    expect(ids.slice(0, 3)).toEqual(['r0', 'r1', 'r2'])
    expect(mocks.fetched.flat()).toHaveLength(20)
  })
})
