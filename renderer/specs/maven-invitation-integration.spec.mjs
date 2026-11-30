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
let isMapLikeItem
let prepareMapStats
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
      resolveId: id => id.startsWith('/data/') ? `\0public-data:${id}` : undefined,
      async load (id) {
        return id.startsWith('\0public-data:') ? await fs.readFile(path.join(ROOT, 'public', id.slice('\0public-data:'.length + 1)), 'utf8') : undefined
      }
    }],
    server: { middlewareMode: true }, appType: 'custom'
  })
  Data = await server.ssrLoadModule('/src/assets/data/index.ts')
  await Data.init('en')
  ;({ parseClipboard } = await server.ssrLoadModule('/src/parser/index.ts'))
  ;({ isMapLikeItem } = await server.ssrLoadModule('/src/web/map-check/is-map-like.ts'))
  ;({ prepareMapStats } = await server.ssrLoadModule('/src/web/map-check/prepare-map-stats.ts'))
})
test.after(async () => { await server?.close(); globalThis.fetch = originalFetch })

function invitation (name, extraMods = '') {
  return `Item Class: Misc Map Items
Rarity: Rare
Dusk Summons
${name}
--------
Atlas Drops: +70% (augmented)
Item Rarity: +41% (augmented)
--------
Item Level: 83
--------
{ Prefix Modifier "Splitting" (Tier: 1) }
Monsters fire 2 additional Projectiles
{ Prefix Modifier "Fleet" (Tier: 1) — Attack, Caster, Speed }
29(25-30)% increased Monster Movement Speed
37(35-45)% increased Monster Attack Speed
44(35-45)% increased Monster Cast Speed
{ Suffix Modifier "of Impotence" (Tier: 1) }
Players have 25% less Area of Effect
{ Suffix Modifier "of Exposure" (Tier: 1) — Elemental, Resistance }
Players have -10(-12--9)% to all maximum Resistances
${extraMods}--------
For those who must not endure it,
there may be found a perverse joy${' '}
in watching the struggle for survival.
--------
Open portals to The Maven's Crucible by using this item in a personal Map Device. While viewing your Atlas, Right-click this item to pinpoint its location.
`
}

function mapCheck (text) {
  const result = parseClipboard(text)
  assert.equal(result.isOk(), true, result.error)
  assert.equal(result.value.category, 'Invitation')
  assert.equal(isMapLikeItem(result.value), true)
  assert.deepEqual(result.value.unknownModifiers, [])
  return prepareMapStats(result.value)
}

test('map-checks the reported Maven\'s Invitation: The Atlas', () => {
  assert.deepEqual(mapCheck(invitation('Maven\'s Invitation: The Atlas')), [
    { matcher: 'Monsters fire # additional Projectiles', roll: 2 },
    { matcher: '#% increased Monster Movement Speed', roll: 29 },
    { matcher: '#% increased Monster Attack Speed', roll: 37 },
    { matcher: '#% increased Monster Cast Speed', roll: 44 },
    { matcher: 'Players have #% less Area of Effect', roll: 25 },
    { matcher: 'Players have #% to all maximum Resistances', roll: -10 }
  ])
})

test('map-checks modifiers that Eldritch invitations cannot roll', () => {
  const stats = mapCheck(invitation('Maven\'s Invitation: The Feared',
    '{ Prefix Modifier "Hexproof" (Tier: 1) }\nMonsters are Hexproof\n' +
    '{ Suffix Modifier "of Challenge" (Tier: 1) }\nMaven releases all Bosses at once\n'))
  assert.deepEqual(stats.slice(-2).map(stat => stat.matcher),
    ['Monsters are Hexproof', 'Maven releases all Bosses at once'])
})

// The "MavenMap...New" base items in the 3.30.0.4.3 game tables. The trade site is not
// the source: it lists only The Atlas, and map check does not need a tradeable item.
const NAMES = {
  'Maven\'s Invitation: The Atlas': ['Приглашение Мейвен: Атлас', '메이븐의 초대: 아틀라스', '釋界之邀：輿圖'],
  'Maven\'s Invitation: The Formed': ['Приглашение Мейвен: Обращённые', '메이븐의 초대: 형성된 영역', '釋界之邀：塑型'],
  'Maven\'s Invitation: The Twisted': ['Приглашение Мейвен: Искажённые', '메이븐의 초대: 뒤틀린 영역', '釋界之邀：扭曲'],
  'Maven\'s Invitation: The Forgotten': ['Приглашение Мейвен: Позабытые', '메이븐의 초대: 잊혀진 영역', '釋界之邀：遺忘'],
  'Maven\'s Invitation: The Remembered': ['Приглашение Мейвен: Памятные', '메이븐의 초대: 기억되는 자들', '釋界之邀：返憶'],
  'Maven\'s Invitation: The Feared': ['Приглашение Мейвен: Внушающие страх', '메이븐의 초대: 끔찍한 영역', '釋界之邀：恐懼'],
  'Maven\'s Invitation: The Elderslayers': ['Приглашение Мейвен: Убийцы Древнего', '메이븐의 초대: 엘더슬레이어', '釋界之邀：尊師殺手']
}

test('lists exactly the current Maven\'s Invitations in every language', async () => {
  for (const [index, language] of ['en', 'ru', 'ko', 'cmn-Hant'].entries()) {
    const lines = (await fs.readFile(path.join(ROOT, `public/data/${language}/items.ndjson`), 'utf8')).trim().split(/\r?\n/)
    const found = lines.map(line => JSON.parse(line)).filter(item => item.refName.startsWith('Maven\'s Invitation'))
    const expected = Object.entries(NAMES).map(([refName, names]) => [refName, index === 0 ? refName : names[index - 1]])
    assert.deepEqual(found.map(item => [item.refName, item.name]).sort(), expected.sort(), language)
    for (const item of found) {
      assert.equal(item.craftable.category, 'Invitation')
      assert.match(item.icon, /^https:\/\//)
    }
  }
})
