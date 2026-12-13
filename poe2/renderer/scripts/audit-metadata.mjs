import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const fixtureDir = path.join(root, 'specs/data')
const kinds = ['filters', 'items', 'stats', 'static']
if (process.argv.includes('--refresh')) {
  for (const kind of kinds) {
    const response = await fetch(`https://www.pathofexile.com/api/trade2/data/${kind}`, {
      headers: { 'User-Agent': 'Krangled-PoE-Trade metadata integration check' }
    })
    if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`)
    const contents = await response.text()
    if (!Array.isArray(JSON.parse(contents).result)) throw new Error(`Invalid ${kind} response`)
    await fs.writeFile(path.join(fixtureDir, `${kind}.json`), contents)
  }
}
const snapshots = Object.fromEntries(await Promise.all(kinds.map(async kind =>
  [kind, JSON.parse(await fs.readFile(path.join(fixtureDir, `${kind}.json`), 'utf8'))]
)))
const ndjson = async name => (await fs.readFile(path.join(root, `public/data/en/${name}.ndjson`), 'utf8')).trim().split('\n').map(JSON.parse)
const localStats = (await ndjson('stats')).flatMap(row => row.stats ?? [row])
const localItems = await ndjson('items')
const officialStats = new Set(snapshots.stats.result.flatMap(group => group.entries.map(entry => entry.id)))
const localStatIds = new Set(localStats.flatMap(stat => Object.values(stat.trade?.ids ?? {}).flat()))
const officialItems = new Set(snapshots.items.result.flatMap(group => group.entries.map(entry => entry.text || entry.type)))
const localItemNames = new Set(localItems.map(item => item.unique ? `${item.refName} ${item.unique.base}` : item.refName))
const officialStatic = new Set(snapshots.static.result.flatMap(group => group.entries.map(entry => entry.id)))
const localStatic = new Set(localItems.flatMap(item => item.tradeTag ? [item.tradeTag] : []))
const categoryOptions = snapshots.filters.result.find(group => group.id === 'type_filters').filters.find(filter => filter.id === 'category').option.options
const officialCategories = new Set(categoryOptions.flatMap(option => option.id ? [option.id] : []))
const source = await fs.readFile(path.join(root, 'src/web/price-check/trade/pathofexile-trade.ts'), 'utf8')
const localCategories = new Set([...source.matchAll(/\[ItemCategory\.\w+, "([a-z.]+)"\]/g)].map(match => match[1]))
const difference = (a, b) => [...a].filter(value => !b.has(value)).sort()
const comparison = (official, local) => ({
  officialCount: official.size,
  localCount: local.size,
  missingLocally: difference(official, local),
  absentFromOfficial: difference(local, official)
})
const report = {
  source: 'https://www.pathofexile.com/api/trade2/data/',
  categories: comparison(officialCategories, localCategories),
  stats: comparison(officialStats, localStatIds),
  items: comparison(officialItems, localItemNames),
  bulkTags: comparison(officialStatic, localStatic)
}
await fs.writeFile(path.join(fixtureDir, 'metadata-audit.json'), JSON.stringify(report, null, 2) + '\n')
for (const [kind, result] of Object.entries(report)) {
  if (typeof result === 'object') console.log(`${kind}: official=${result.officialCount}, local=${result.localCount}, missing=${result.missingLocally.length}, obsolete=${result.absentFromOfficial.length}`)
}
if (report.categories.absentFromOfficial.length) process.exitCode = 1
