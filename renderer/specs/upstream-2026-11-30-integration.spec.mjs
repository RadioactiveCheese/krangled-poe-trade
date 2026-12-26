import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let server
let originalFetch
let parseClipboard
let createPresets
let createTradeRequest
let createExactStatFilters
let Data

test.before(async () => {
  originalFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://local').pathname
    try { return new Response(await fs.readFile(path.join(ROOT, 'public', pathname.replace(/^\//, '')))) }
    catch { return new Response('not found', { status: 404 }) }
  }
  server = await createServer({
    root: ROOT,
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: 'test-public-data-modules', enforce: 'pre',
      resolveId (id) {
        // The real config loads the widgets, whose price refresh timer never lets the process exit
        if (id === '@/web/Config' || id.replace(/\\/g, '/').endsWith('/web/Config.ts')) return '\0test-config'
        return id.startsWith('/data/') ? `\0public-data:${id}` : undefined
      },
      async load (id) {
        if (id === '\0test-config') return `export const AppConfig = () => ({ realm: 'pc-ggg', language: 'en', leagueId: 'Standard', widgets: [] }); export const poeWebApi = () => 'www.pathofexile.com';`
        return id.startsWith('\0public-data:') ? await fs.readFile(path.join(ROOT, 'public', id.slice('\0public-data:'.length + 1)), 'utf8') : undefined
      }
    }],
    server: { middlewareMode: true }, appType: 'custom'
  })
  Data = await server.ssrLoadModule('/src/assets/data/index.ts')
  await Data.init('en')
  ;({ parseClipboard } = await server.ssrLoadModule('/src/parser/index.ts'))
  ;({ createPresets } = await server.ssrLoadModule('/src/web/price-check/filters/create-presets.ts'))
  ;({ createExactStatFilters } = await server.ssrLoadModule('/src/web/price-check/filters/create-stat-filters.ts'))
  ;({ createTradeRequest } = await server.ssrLoadModule('/src/web/price-check/trade/pathofexile-trade.ts'))
})
test.after(async () => { await server?.close(); globalThis.fetch = originalFetch })

function parse (text) {
  const result = parseClipboard(text)
  assert.equal(result.isOk(), true, result.error)
  return result.value
}
const OPTIONS = { league: 'Standard', currency: undefined, collapseListings: 'app', activateStockFilter: false, searchStatRange: 10, useEn: true }
function presets (item) { return createPresets(item, OPTIONS).presets }
const query = preset => createTradeRequest(preset.filters, preset.stats).query

test('searches Facetor\'s Lens by its stored experience in every language', async () => {
  try {
    for (const [language, separator] of [['en', ','], ['ru', '\u00a0'], ['ko', ','], ['cmn-Hant', ',']]) {
      await Data.init(language)
      const strings = Data.CLIENT_STRINGS
      const base = Data.ITEM_BY_REF('ITEM', 'Facetor\'s Lens')[0]
      const amount = ['1234', '567', '890'].join(separator)
      const item = parse(`${strings.ITEM_CLASS}Stackable Currency\n${strings.RARITY}${strings.RARITY_CURRENCY}\n${base.name}\n--------\n${strings.STORED_EXPERIENCE}${amount}\n`)
      assert.equal(item.storedExperience, 1234567890, language)
      const [preset] = presets(item)
      const filter = preset.stats.find(stat => stat.tradeId[0] === 'item.stored_experience')
      assert.equal(filter.disabled, false)
      filter.roll.min = 1200
      assert.deepEqual(query(preset).filters.misc_filters.filters.stored_experience.min, 1_200_000_000)
    }
  } finally { await Data.init('en') }
})

test('recognizes every unique Fishing Rod on trade in every language', async () => {
  const lists = await Promise.all(['en', 'ru', 'ko', 'cmn-Hant'].map(async language =>
    (await fs.readFile(path.join(ROOT, `public/data/${language}/items.ndjson`), 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line))))
  for (const items of lists) {
    assert.deepEqual(items.filter(item => item.unique?.base === 'Fishing Rod').map(item => item.refName).sort(),
      ['Reefbane', 'Song of the Sirens', 'The Wellhook'])
  }
  const item = parse('Item Class: Fishing Rods\nRarity: Unique\nReefbane\nFishing Rod\n--------\nItem Level: 80\n')
  assert.equal(item.info.refName, 'Reefbane')
})

const flask = mods => `Item Class: Utility Flasks
Rarity: Magic
Granite Flask
--------
Item Level: 80
--------
${mods}
`
const PREFIX = '{ Prefix Modifier "Alchemist\'s" (Tier: 1) }\n25(25-20)% reduced Duration\n25% increased effect'
const SUFFIX = '{ Suffix Modifier "of the Armadillo" (Tier: 1) — Defences, Armour }\n60(56-60)% increased Armour during Effect'

test('offers the open affix of a Magic flask, but not of a full one', () => {
  const empty = mods => presets(parse(flask(mods))).flatMap(preset => preset.stats)
    .filter(stat => stat.tradeId[0] === 'item.has_empty_modifier')
  const one = empty(PREFIX)
  const other = empty(SUFFIX)
  assert.equal(one.length, 1)
  assert.equal(other.length, 1)
  assert.equal(one[0].hidden, undefined)
  assert.equal(one[0].disabled, true)
  assert.notEqual(one[0].option.value, other[0].option.value)
  assert.deepEqual(empty(`${PREFIX}\n${SUFFIX}`), [])
  assert.deepEqual(empty(`${PREFIX}\n--------\nCorrupted`), [])
})

test('keeps synthesised items out of searches for ordinary bases only', () => {
  const base = extra => parse(`Item Class: Rings\nRarity: Normal\n${extra ? 'Synthesised ' : ''}Vermillion Ring\n--------\nItem Level: 86\n${extra}`)
  const option = item => query(presets(item)[0]).filters.misc_filters?.filters.synthesised_item
  assert.deepEqual(option(base('')), { option: 'false' })
  assert.equal(option(base('--------\nSynthesised Item\n')), undefined)
})

test('counts increased Chance to Block towards the shield block roll', () => {
  const item = parse(`Item Class: Shields
Rarity: Rare
Doom Ward
Pinnacle Tower Shield
--------
Chance to Block: 30% (augmented)
Armour: 1234
--------
Item Level: 86
--------
{ Prefix Modifier "Test" (Tier: 1) }
20(15-25)% increased Chance to Block
`)
  const stats = presets(item).flatMap(preset => preset.stats)
  const block = stats.find(stat => stat.tradeId[0] === 'item.block')
  assert.equal(block.roll.value, 30)
  assert.ok(block.roll.bounds.min < 30 && block.roll.bounds.max > 30, JSON.stringify(block.roll))
  assert.ok(block.sources.length > 0)
})

test('searches area level 84 Chronicles of Atzoatl in their own bracket', async () => {
  const { createFilters } = await server.ssrLoadModule('/src/web/price-check/filters/create-item-filters.ts')
  const item = level => ({ category: 'Currency', info: { refName: 'Chronicle of Atzoatl' }, areaLevel: level, influences: [], statsByType: [], newMods: [] })
  assert.equal(createFilters(item(83), { ...OPTIONS, exact: true }).areaLevel.value, 80)
  assert.equal(createFilters(item(84), { ...OPTIONS, exact: true }).areaLevel.value, 84)
})
