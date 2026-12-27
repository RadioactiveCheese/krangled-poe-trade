import { shallowRef } from 'vue'
import { CLIENT_STRINGS } from '@/assets/data'
import {
  ELDRITCH_IMPLICIT_METADATA,
  type EldritchImplicitInfluence
} from './eldritch-implicit-metadata'

/* Whether tooltips render the item-makeup view (one row per modifier, with
   affix names) instead of trade-site parity. Toggled from the results
   header; shared across every tooltip for the session. */
export const makeupViewEnabled = shallowRef(false)

export enum TradeNumberColors {
  White = 0,
  Augmented = 1,
  Unmet = 2,
  Physical = 3,
  Fire = 4,
  Cold = 5,
  Lightning = 6,
  Chaos = 7,
  Unique = 8,
  Currency = 10,
  Divination = 12,
  /* Obstructed Chronicle rooms in PoE 1, Sanctum pacts in PoE 2. */
  Obstructed = 15,
  Enchant = 8729,
  Fractured = 8730,
  Crafted = 8734,
  Desecrated = 8731,
  Sanctified = 8732,
  Mutated = 8733,
  Unreachable = 9,
  Reward = 11,
  SanctumBoon = 13,
  SanctumCurse = 14,
  GrantedSkill = 25
}

export type TradeRichText = string | number | {
  text?: TradeRichText
  value?: TradeRichText
  description?: TradeRichText
}

export interface TradeDataLine {
  name: TradeRichText
  values?: Array<[TradeRichText, TradeNumberColors]>
  displayMode: number
  type?: number
}

interface TradeModMetadata {
  name?: string
  tier?: string
  level?: number
  magnitudes?: Array<{ hash?: string, min: string | number, max: string | number }>
}

export type TradeModHashes = [string, number[] | null]

interface FetchResultMod {
  description?: TradeRichText
  text?: TradeRichText
  value?: TradeRichText
  hash?: string
  flags?: {
    crafted?: true
    fractured?: true
  }
  mods?: TradeModMetadata[]
}

type FetchResultModLine = TradeRichText | FetchResultMod

export interface DisplayItemLine {
  text: string
  tier?: string
  value?: string | number
  color: TradeNumberColors
  influence?: EldritchImplicitInfluence
  modCategory?: 'fractured' | 'explicit' | 'crafted' | 'veiled' | 'desecrated' | 'mutated'
  /* The trade API's property `type` (e.g. 99 = Memory Strands,
     110 = Intangibility) — lets the renderer key special chrome off the
     stable number instead of localized text. */
  propType?: number
  /* Underlying affix name(s), e.g. "of the Apt"; lines the API sums from
     several mods join their names with " + ", mirroring how tiers join. */
  modName?: string
  affixParts?: DisplayAffixPart[]
}

export interface DisplayAffixPart {
  name?: string
  tier?: string
  level?: number
  range?: string
}

export interface DisplaySocket {
  group: number
  attr?: string
  sColour?: string
}

export type DisplayInfluence =
  'shaper' |
  'elder' |
  'crusader' |
  'hunter' |
  'redeemer' |
  'warlord' |
  'searing-exarch' |
  'eater-of-worlds'

const CLASSIC_INFLUENCES: Array<{
  field: string
  display: DisplayInfluence
}> = [
  { field: 'shaper', display: 'shaper' },
  { field: 'elder', display: 'elder' },
  { field: 'crusader', display: 'crusader' },
  { field: 'hunter', display: 'hunter' },
  { field: 'redeemer', display: 'redeemer' },
  { field: 'warlord', display: 'warlord' }
]

/* Item-state markers that share the two header-cap slots with influence
   emblems (influence takes precedence). 'foresight' marks an item with
   Hinekora's Lock applied; 'breach' marks Foulborn items (the trade API
   calls them "mutated"); 'memory' marks items carrying Memory Strands. */
export type DisplayItemSymbol =
  'foresight' | 'synthesised' | 'veiled' | 'breach' | 'memory' | 'vestigial'

export interface DisplayItem {
  title: string[]
  rarity: string
  frameType?: number
  influences: DisplayInfluence[]
  symbols?: DisplayItemSymbol[]
  nameBlock?: DisplayItemLine[]
  itemProps?: DisplayItemLine[]
  runeMods?: DisplayItemLine[]
  grantSkill?: DisplayItemLine[]
  desecratedMods?: DisplayItemLine[]
  mutatedMods?: DisplayItemLine[]
  pseudoMods?: DisplayItemLine[]
  /* The API's `additionalProperties`: Chronicle of Atzoatl rooms, gem
     experience. */
  additionalProps?: DisplayItemLine[]
  enchantMods?: DisplayItemLine[]
  implicitMods?: DisplayItemLine[]
  fracturedMods?: DisplayItemLine[]
  explicitMods?: DisplayItemLine[]
  craftedMods?: DisplayItemLine[]
  veiledMods?: DisplayItemLine[]
  itemTags?: DisplayItemLine[]
  summary?: DisplayItemSummary[]
  sockets?: DisplaySocket[]
  icon?: {
    url: string
    w: number
    h: number
  }
}

export interface DisplayItemSummary {
  label: 'Base Percentile' | 'Armour' | 'Evasion Rating' | 'Energy Shield' | 'Ward' | 'DPS' | 'Physical DPS' | 'Elemental DPS'
  value: string
  color?: 'physical' | 'elemental'
}

export interface FetchItem {
  w?: number
  h?: number
  icon?: string
  name?: string
  typeLine?: string
  baseType?: string
  rarity?: string
  frameType?: number
  ilvl?: number
  identified?: boolean
  stackSize?: number
  corrupted?: boolean
  duplicated?: boolean
  split?: boolean
  synthesised?: boolean
  fractured?: boolean
  replica?: boolean
  foreseeing?: boolean
  /* Foulborn item ("Foulborn <name>" uniques). */
  mutated?: boolean
  /* Item with Memory Strands. */
  memoryItem?: boolean
  /* Vestigial unique. */
  vestigial?: boolean
  influences?: Record<string, boolean>
  searing?: boolean
  tangled?: boolean
  sockets?: DisplaySocket[]
  properties?: TradeDataLine[]
  additionalProperties?: TradeDataLine[]
  requirements?: TradeDataLine[]
  enchantMods?: FetchResultModLine[]
  implicitMods?: FetchResultModLine[]
  fracturedMods?: FetchResultModLine[]
  explicitMods?: FetchResultModLine[]
  craftedMods?: FetchResultModLine[]
  veiledMods?: FetchResultModLine[]
  extended?: {
    base_defence_percentile?: number
    ar?: number
    ev?: number
    es?: number
    ward?: number
    dps?: number
    pdps?: number
    edps?: number
    hashes?: Record<string, TradeModHashes[]>
    mods?: Record<string, TradeModMetadata[]>
    [key: string]: unknown
  }
  note?: string
}

export interface FetchResultForTooltip {
  item: FetchItem
}

export function findPropertyValue (item: FetchItem, type: number): string | undefined {
  const value = item.properties?.find(prop => prop.type === type)?.values?.[0]?.[0]
  return value != null ? parseTradeText(value) : undefined
}

export function parseFetchResult (result: FetchResultForTooltip): DisplayItem {
  const title: string[] = []
  if (result.item.name) title.push(result.item.name)
  if (result.item.typeLine) title.push(result.item.typeLine)

  return {
    title,
    rarity: result.item.rarity ?? 'Normal',
    frameType: result.item.frameType,
    influences: parseInfluences(result.item),
    symbols: buildItemSymbols(result.item),
    nameBlock: buildNameBlock(result.item.properties),
    itemProps: buildItemProps(result.item.ilvl, result.item.requirements),
    summary: buildItemSummary(result.item.extended),
    ...parseMods(result),
    additionalProps: buildAdditionalProps(result.item.additionalProperties),
    veiledMods: result.item.veiledMods?.map(parseVeiledMod),
    itemTags: buildItemTags(result.item),
    sockets: result.item.sockets,
    icon: result.item.icon
      ? {
          url: result.item.icon,
          w: result.item.w ?? 1,
          h: result.item.h ?? 1
        }
      : undefined
  }
}

function buildItemSummary (extended: FetchItem['extended']): DisplayItemSummary[] | undefined {
  if (!extended) return undefined
  const summary: DisplayItemSummary[] = []
  if (extended.base_defence_percentile != null) {
    summary.push({ label: 'Base Percentile', value: `${extended.base_defence_percentile}%` })
  }
  if (extended.ar != null) summary.push({ label: 'Armour', value: String(extended.ar) })
  if (extended.ev != null) summary.push({ label: 'Evasion Rating', value: String(extended.ev) })
  if (extended.es != null) summary.push({ label: 'Energy Shield', value: String(extended.es) })
  if (extended.ward != null) summary.push({ label: 'Ward', value: String(extended.ward) })
  if (extended.dps != null) summary.push({ label: 'DPS', value: String(extended.dps) })
  if (extended.pdps != null) summary.push({ label: 'Physical DPS', value: String(extended.pdps), color: 'physical' })
  if (extended.edps != null) summary.push({ label: 'Elemental DPS', value: String(extended.edps), color: 'elemental' })
  return summary.length ? summary : undefined
}

function parseInfluences (item: FetchItem): DisplayInfluence[] {
  const influences = CLASSIC_INFLUENCES
    .filter(({ field }) => item.influences?.[field] === true)
    .map(({ display }) => display)

  if (item.searing === true) influences.push('searing-exarch')
  // The PoE 1 trade API calls Eater of Worlds influence "tangled".
  if (item.tangled === true) influences.push('eater-of-worlds')

  return influences
}

function parseMods (result: FetchResultForTooltip): Pick<DisplayItem,
  'enchantMods' | 'implicitMods' | 'fracturedMods' | 'explicitMods' | 'craftedMods'> {
  const modMetadata = result.item.extended?.mods
  const modHashes = result.item.extended?.hashes

  return {
    enchantMods: parseModBlock(
      result.item.enchantMods,
      TradeNumberColors.Enchant,
      modMetadata?.enchant,
      modHashes?.enchant
    ),
    implicitMods: parseModBlock(
      result.item.implicitMods,
      TradeNumberColors.Augmented,
      modMetadata?.implicit,
      modHashes?.implicit,
      undefined,
      result.item
    ),
    fracturedMods: parseModBlock(
      result.item.fracturedMods,
      TradeNumberColors.Fractured,
      modMetadata?.fractured,
      modHashes?.fractured,
      'fractured'
    ),
    explicitMods: parseModBlock(
      result.item.explicitMods,
      TradeNumberColors.Augmented,
      modMetadata?.explicit,
      modHashes?.explicit,
      'explicit'
    ),
    craftedMods: parseModBlock(
      result.item.craftedMods,
      TradeNumberColors.Crafted,
      modMetadata?.crafted,
      modHashes?.crafted,
      'crafted'
    )
  }
}

export function parseModBlock (
  lines: FetchResultModLine[] | undefined,
  color: TradeNumberColors,
  mods?: TradeModMetadata[],
  hashes?: TradeModHashes[],
  modCategory?: DisplayItemLine['modCategory'],
  eldritchItem?: Pick<FetchItem, 'searing' | 'tangled'>
): DisplayItemLine[] | undefined {
  if (!lines) return undefined

  return lines.map((line, index) => {
    const eldritch = eldritchItem ? getEldritchImplicit(line, eldritchItem) : undefined
    const affixParts = getRichAffixParts(line) ?? getLegacyAffixParts(index, mods, hashes)
    return {
      text: parseTradeText(line),
      color: getModColor(line, color),
      tier: joinAffixPart(affixParts, 'tier') ?? eldritch?.tier,
      influence: eldritch?.influence,
      modCategory: getModCategory(line, modCategory),
      modName: joinAffixPart(affixParts, 'name'),
      affixParts
    }
  })
}

function getEldritchImplicit (
  line: FetchResultModLine,
  item: Pick<FetchItem, 'searing' | 'tangled'>
): { influence: EldritchImplicitInfluence, tier?: string } | undefined {
  if (typeof line !== 'object' || line == null || !('hash' in line) || !line.hash) return undefined

  const tradeId = line.hash.startsWith('stat.') ? line.hash.slice('stat.'.length) : line.hash
  const metadata = ELDRITCH_IMPLICIT_METADATA[tradeId]
  if (!metadata) return undefined
  if (metadata.influence === 'searing-exarch' && item.searing !== true) return undefined
  if (metadata.influence === 'eater-of-worlds' && item.tangled !== true) return undefined

  const ranks = new Set<number>()
  for (const mod of line.mods ?? []) {
    if (!mod.magnitudes?.length) continue
    const fingerprint = mod.magnitudes
      .map(magnitude => `${normalizeMagnitude(magnitude.min)},${normalizeMagnitude(magnitude.max)}`)
      .join(';')
    for (const rank of metadata.tiers[fingerprint] ?? []) ranks.add(rank)
  }

  const rank = ranks.size === 1 ? [...ranks][0] : undefined
  return {
    influence: metadata.influence,
    tier: rank != null ? eldritchTierLabel(rank) : undefined
  }
}

function normalizeMagnitude (value: string | number): string {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? String(numeric) : String(value)
}

function eldritchTierLabel (rank: number): string | undefined {
  const labels = [
    undefined,
    CLIENT_STRINGS?.ELDRITCH_MOD_R1 ?? 'Lesser',
    CLIENT_STRINGS?.ELDRITCH_MOD_R2 ?? 'Greater',
    CLIENT_STRINGS?.ELDRITCH_MOD_R3 ?? 'Grand',
    CLIENT_STRINGS?.ELDRITCH_MOD_R4 ?? 'Exceptional',
    CLIENT_STRINGS?.ELDRITCH_MOD_R5 ?? 'Exquisite',
    CLIENT_STRINGS?.ELDRITCH_MOD_R6 ?? 'Perfect'
  ]
  return labels[rank]
}

function getModCategory (
  line: FetchResultModLine,
  fallback: DisplayItemLine['modCategory']
): DisplayItemLine['modCategory'] {
  if (typeof line !== 'object' || line == null) return fallback
  const flags = 'flags' in line ? line.flags : undefined
  const hash = 'hash' in line ? line.hash : undefined
  if (flags?.fractured || hash?.includes('.fractured.')) return 'fractured'
  if (flags?.crafted || hash?.includes('.crafted.')) return 'crafted'
  return fallback
}

function parseVeiledMod (mod: FetchResultModLine): DisplayItemLine {
  const sourceText = parseTradeText(mod)
  const hash = typeof mod === 'object' && mod != null && 'hash' in mod ? mod.hash : undefined
  const isPrefix = hash?.toLowerCase().includes('prefix') || /^prefix\b/i.test(sourceText)
  const isSuffix = hash?.toLowerCase().includes('suffix') || /^suffix\b/i.test(sourceText)
  return {
    text: isPrefix ? 'Unrevealed Prefix' : isSuffix ? 'Unrevealed Suffix' : sourceText,
    color: TradeNumberColors.Augmented,
    modCategory: 'veiled'
  }
}

export interface DisplayAffix {
  side: 'prefix' | 'suffix'
  tier?: string
  modName?: string
  lines: DisplayItemLine[]
}

/* The item-makeup view: one row per modifier, prefixes before suffixes.
   A hybrid mod's stat lines collapse into the row of the first line backed
   by the same underlying mod. Only lines backed by exactly one named mod can
   group — lines the API summed from several mods (joined "A + B" names)
   keep their own row, since their composition can't be recovered. */
export function groupAffixesByMod (groups: Array<DisplayItemLine[] | undefined>): DisplayAffix[] {
  const affixes: DisplayAffix[] = []
  for (const line of groups.flatMap(group => group ?? [])) {
    const groupable = line.modName != null && !line.modName.includes(' + ')
    const existing = groupable
      ? affixes.find(affix =>
          affix.modName === line.modName &&
        affix.tier === line.tier &&
        affix.lines[0].modCategory === line.modCategory)
      : undefined
    if (existing) {
      existing.lines.push(line)
    } else {
      affixes.push({ side: affixSide(line), tier: line.tier, modName: line.modName, lines: [line] })
    }
  }
  return [
    ...affixes.filter(affix => affix.side === 'prefix'),
    ...affixes.filter(affix => affix.side === 'suffix')
  ]
}

/* Crafted-mod ranks ("R2") carry no side, so their name decides: English
   suffixes always read "of ...". Unrevealed veiled lines encode the side in
   their normalized text. */
function affixSide (line: DisplayItemLine): DisplayAffix['side'] {
  if (line.tier?.startsWith('P')) return 'prefix'
  if (line.tier?.startsWith('S')) return 'suffix'
  if (line.text === 'Unrevealed Prefix') return 'prefix'
  if (line.text === 'Unrevealed Suffix') return 'suffix'
  if (line.modName != null) return /^of /.test(line.modName) ? 'suffix' : 'prefix'
  return 'suffix'
}

export function orderDisplayAffixes (groups: Array<DisplayItemLine[] | undefined>): DisplayItemLine[] {
  const categoryOrder: Record<NonNullable<DisplayItemLine['modCategory']>, number> = {
    fractured: 0,
    explicit: 1,
    crafted: 2,
    veiled: 3,
    desecrated: 4,
    mutated: 5
  }
  const sideOrder = (line: DisplayItemLine) => line.tier?.startsWith('P')
    ? 0
    : line.tier?.startsWith('S') ? 1 : 2

  return groups
    .flatMap(group => group ?? [])
    .map((line, index) => ({ line, index }))
    .sort((a, b) => {
      return sideOrder(a.line) - sideOrder(b.line) ||
        categoryOrder[a.line.modCategory ?? 'explicit'] - categoryOrder[b.line.modCategory ?? 'explicit'] ||
        a.index - b.index
    })
    .map(({ line }) => line)
}

function getModColor (line: FetchResultModLine, fallback: TradeNumberColors): TradeNumberColors {
  if (typeof line !== 'object' || line == null) return fallback
  const flags = 'flags' in line ? line.flags : undefined
  const hash = 'hash' in line ? line.hash : undefined
  if (flags?.fractured || hash?.includes('.fractured.')) return TradeNumberColors.Fractured
  if (flags?.crafted || hash?.includes('.crafted.')) return TradeNumberColors.Crafted
  return fallback
}

function getRichAffixParts (line: FetchResultModLine): DisplayAffixPart[] | undefined {
  if (typeof line !== 'object' || line == null || !('mods' in line)) return undefined
  return line.mods?.map(toAffixPart)
}

function getLegacyAffixParts (
  displayIndex: number,
  mods?: TradeModMetadata[],
  hashes?: TradeModHashes[]
): DisplayAffixPart[] | undefined {
  const indexes = hashes?.[displayIndex]?.[1]
  if (!indexes?.length || !mods?.length) return undefined
  return indexes.map(index => mods[index]).filter(Boolean).map(toAffixPart)
}

function toAffixPart (mod: TradeModMetadata): DisplayAffixPart {
  const ranges = mod.magnitudes?.map(magnitude => formatMagnitudeRange(magnitude.min, magnitude.max))
  return {
    name: mod.name || undefined,
    tier: mod.tier || undefined,
    level: mod.level,
    range: ranges?.length ? ranges.join(', ') : undefined
  }
}

function formatMagnitudeRange (min: string | number, max: string | number): string {
  const normalizedMin = normalizeMagnitude(min)
  const normalizedMax = normalizeMagnitude(max)
  return normalizedMin === normalizedMax ? normalizedMin : `${normalizedMin}–${normalizedMax}`
}

function joinAffixPart (parts: DisplayAffixPart[] | undefined, key: 'name' | 'tier'): string | undefined {
  const values = parts?.map(part => part[key]).filter((value): value is string => Boolean(value))
  return values?.length ? values.join(' + ') : undefined
}

function buildNameBlock (properties: TradeDataLine[] | undefined): DisplayItemLine[] | undefined {
  if (!properties?.length) return undefined

  return properties.flatMap(property => {
    const name = parseTradeText(property.name)
    const values = (property.values ?? []).map(([value]) => parseTradeText(value))
    if (!name && !values.length) return []
    const color = property.values?.[0]?.[1] ?? TradeNumberColors.White
    if (name.includes('{0}')) {
      let text = name
      values.forEach((value, index) => { text = text.replace(`{${index}}`, value) })
      return [{ text, color, propType: property.type }]
    }
    return [{
      text: name ? `${name}: ` : '',
      value: values.join(', '),
      color,
      propType: property.type
    }]
  })
}

/* Section headers ("Open Rooms:") arrive with no values; room lines arrive
   with no name. Headers take the label styling, values their own colour. */
function buildAdditionalProps (properties: TradeDataLine[] | undefined): DisplayItemLine[] | undefined {
  if (!properties?.length) return undefined
  const lines = properties.flatMap((property): DisplayItemLine[] => {
    const name = parseTradeText(property.name)
    const values = (property.values ?? []).map(([value]) => parseTradeText(value))
    const color = property.values?.[0]?.[1] ?? TradeNumberColors.White
    if (!values.length) return name ? [{ text: name, value: '', color, propType: property.type }] : []
    if (!name) return [{ text: values.join(', '), color, propType: property.type }]
    if (name.includes('{0}')) {
      let text = name
      values.forEach((value, index) => { text = text.replace(`{${index}}`, value) })
      return [{ text, color, propType: property.type }]
    }
    return [{ text: `${name}: `, value: values.join(', '), color, propType: property.type }]
  })
  return lines.length ? lines : undefined
}

function buildItemProps (itemLevel: number | undefined, requirements: TradeDataLine[] | undefined): DisplayItemLine[] | undefined {
  const block: DisplayItemLine[] = []
  // Currency-like items (Chronicles, gems) report ilvl 0; the game shows none.
  if (itemLevel) {
    block.push({ text: 'Item Level: ', value: itemLevel, color: TradeNumberColors.White })
  }
  if (requirements?.length) {
    const level = requirements.find(req => req.type === 62 || parseTradeText(req.name).toLowerCase() === 'level')
    const attributes = requirements
      .filter(req => req !== level)
      .map(req => `${parseTradeText(req.values?.[0]?.[0] ?? '')} ${parseTradeText(req.name)}`.trim())
    const levelValue = level ? parseTradeText(level.values?.[0]?.[0] ?? '') : ''
    const levelLabel = level ? parseTradeText(level.name) : ''
    block.push({
      text: level ? `Requires ${levelLabel} ` : 'Requires ',
      value: [levelValue, ...attributes].filter(Boolean).join(', '),
      color: TradeNumberColors.White
    })
  }
  return block.length ? block : undefined
}

function buildItemSymbols (item: FetchItem): DisplayItemSymbol[] | undefined {
  const symbols: DisplayItemSymbol[] = []
  if (item.foreseeing) symbols.push('foresight')
  if (item.mutated) symbols.push('breach')
  if (item.vestigial) symbols.push('vestigial')
  if (item.synthesised) symbols.push('synthesised')
  if (item.veiledMods?.length) symbols.push('veiled')
  if (item.memoryItem) symbols.push('memory')
  return symbols.length ? symbols : undefined
}

function buildItemTags (item: FetchItem): DisplayItemLine[] | undefined {
  const tags: DisplayItemLine[] = []
  if (item.identified === false) tags.push({ text: 'Unidentified', color: TradeNumberColors.Unmet })
  if (item.corrupted) tags.push({ text: 'Corrupted', color: TradeNumberColors.Unmet })
  if (item.duplicated) tags.push({ text: 'Mirrored', color: TradeNumberColors.Augmented })
  if (item.split) tags.push({ text: 'Split', color: TradeNumberColors.Augmented })
  if (item.synthesised) tags.push({ text: 'Synthesised', color: TradeNumberColors.Augmented })
  if (item.fractured) tags.push({ text: 'Fractured Item', color: TradeNumberColors.Fractured })
  if (item.replica) tags.push({ text: 'Replica', color: TradeNumberColors.Unique })
  return tags.length ? tags : undefined
}

/* The API wraps game terms in "[Key|Display]" (or "[Term]") lore markup,
   e.g. the Intangibility property name arrives as
   "[Intangibility|Intangibility]" — only the display half is shown. */
function stripLoreMarkup (text: string): string {
  return text.replace(/\[([^[\]]*)\]/g, (_, inner: string) => inner.split('|').pop()!)
}

function parseTradeText (text: TradeRichText | FetchResultMod): string {
  if (typeof text === 'string') return stripLoreMarkup(text)
  if (typeof text === 'number') return String(text)
  if (text == null || typeof text !== 'object') return ''
  if ('description' in text && text.description != null) return parseTradeText(text.description)
  if ('text' in text && text.text != null) return parseTradeText(text.text)
  if ('value' in text && text.value != null) return parseTradeText(text.value)
  return ''
}

export const testExports = {
  parseFetchResult,
  orderDisplayAffixes
}
