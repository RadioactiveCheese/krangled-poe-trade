import type { UltimatumChallenge, UltimatumReward } from '@/parser/ParsedItem'
import type { ItemInfluence, ItemCategory } from '@/parser'
import type { StatCalculated } from '@/parser/modifiers'
import type { Stat } from '@/assets/data'
import { ModifierType, ModifierMechanic } from '@/parser/modifiers'

export interface FilterPreset {
  id: string
  filters: ItemFilters
  stats: FilterOrGroup[]
}

interface SearchFilter {
  name?: string
  nameTrade?: string
  baseType?: string
  baseTypeTrade?: string
  discriminatorTrade?: string
  category?: ItemCategory
}

interface SearchFilterSub extends SearchFilter {
  sub?: SearchFilter & { disabled: boolean }
}

export interface ItemFilters {
  searchExact: SearchFilterSub
  searchRelaxed?: SearchFilterSub & { disabled: boolean }
  discriminator?: {
    value?: string
    trade: string
    option?: string
  }
  mercenaryBuild?: {
    value: string
    tradeId: string
    disabled: boolean
    variants?: {
      normal: { value: string, tradeId: string }
      infamous: { value: string, tradeId: string }
    }
  }
  rarity?: {
    value: string
    disabled: boolean
  }
  linkedSockets?: FilterNumeric
  whiteSockets?: FilterNumeric
  corrupted?: {
    value: boolean
    // Unset leaves twice-corrupted items in the results.
    twice?: boolean
    exact?: boolean
  }
  fractured?: {
    value: false
  }
  synthesised?: {
    value: false
  }
  imbuedGem?: {
    disabled: true
  }
  mirrored?: {
    disabled: boolean
    hidden: boolean
  }
  split?: {
    disabled: boolean
    hidden: boolean
  }
  notCatalysed?: {
    disabled: boolean
  }
  foil?: {
    disabled: boolean
  }
  foulborn?: {
    value: boolean
  }
  vestigial?: {
    value: boolean
  }
  influences?: Array<{
    value: ItemInfluence
    disabled: boolean
  }>
  quality?: FilterNumeric
  gemLevel?: FilterNumeric
  mapTier?: FilterNumeric
  mapBlighted?: {
    value: 'Blighted' | 'Blight-ravaged' | false
  }
  mapCompletionReward?: {
    name: string
    nameTrade: string
  }
  itemLevel?: FilterNumeric
  stackSize?: FilterNumeric
  unidentified?: {
    value: true
    disabled: boolean
  }
  veiled?: {
    statRefs: string[]
    disabled: boolean
  }
  areaLevel?: FilterNumeric
  ultimatum?: {
    challenge?: { value: UltimatumChallenge, text: string, disabled: boolean }
    reward?: { value: UltimatumReward, text: string, uniqueTrade?: string, disabled: boolean }
    sacrifice?: { nameTrade: string, text: string, disabled: boolean }
    // Filtered in the app: the trade site has no sacrifice quantity filter.
    quantity?: FilterNumeric
  }
  chartShape?: {
    value: string
    name: string
    disabled: boolean
  }
  trade: {
    offline: boolean
    onlineInLeague: boolean
    merchantOnly: boolean
    listed: string | null
    currency: string | null
    league: string
    collapseListings: 'api' | 'app'
    collapseMerchant: boolean
  }
}

export interface FilterNumeric {
  value: number
  max?: number | undefined
  disabled: boolean
}

export type FilterOrGroup =
  | StatFilter
  | FilterGroup

export interface FilterGroup {
  group: 'not' | 'one' | 'mercenary'
  expanded: boolean // NOTE: mutable in UI
  meta: StatFilter
  stats: StatFilter[]
}

export function isFilterEnabled (filter: FilterOrGroup): boolean {
  if (!filter.group) return !filter.disabled
  return !filter.meta.disabled && (filter.group !== 'one' || filter.stats.some(stat => !stat.disabled))
}

export interface StatFilter {
  group?: never
  tradeId: string[]
  statRef: string
  text: string
  tag: FilterTag
  oils?: string[]
  mercenary?: { icon?: string, tier?: number, maxTier?: boolean, supportFamilies?: Stat[][] }
  reminderText?: string
  sources: StatCalculated['sources']
  not?: true
  roll?: {
    value: number
    min: number | '' | undefined // NOTE: mutable in UI
    max: number | '' | undefined // NOTE: mutable in UI
    default: { min: number, max: number }
    bounds?: { min: number, max: number }
    tradeInvert?: boolean
    dp: boolean
    isNegated: boolean
    goodness?: number
  }
  option?: {
    value: number // NOTE: mutable in UI
  }
  hidden?: string
  disabled: boolean // NOTE: mutable in UI
}

const _INTERNAL_TRADE_IDS = [
  'item.not_group',
  'item.count_one_group',
  'item.base_percentile',
  'item.memory_strands',
  'item.armour',
  'item.evasion_rating',
  'item.energy_shield',
  'item.ward',
  'item.block',
  'item.total_dps',
  'item.physical_dps',
  'item.elemental_dps',
  'item.crit',
  'item.aps',
  'item.has_empty_modifier',
  'item.mercenary_6link',
  'item.map_item_quantity',
  'item.map_atlas_drops',
  'item.map_item_rarity',
  'item.map_pack_size',
  'item.chart_sulphur',
  'item.chart_gold',
  'item.heist_job_lockpicking',
  'item.heist_job_bruteforce',
  'item.heist_job_perception',
  'item.heist_job_demolition',
  'item.heist_job_counterthaumaturgy',
  'item.heist_job_trapdisarmament',
  'item.heist_job_agility',
  'item.heist_job_deception',
  'item.heist_job_engineering',
  'item.heist_target_priceless',
  'item.heist_wings_revealed',
  'item.heist_wings_total',
  'item.stored_experience'
] as const

export type InternalTradeId = typeof _INTERNAL_TRADE_IDS[number]
export const INTERNAL_TRADE_IDS = _INTERNAL_TRADE_IDS as readonly string[]

export enum ItemHasEmptyModifier {
  Any = 0,
  Prefix = 1,
  Suffix = 2
}

enum FilterTagExtra {
  Variant = 'variant',
  Property = 'property',
  Brick = 'brick',
  MercenaryPrimary = 'mercenary-primary',
  MercenarySecondary = 'mercenary-secondary',
  MercenaryUtility = 'mercenary-utility',
  MercenarySupport = 'mercenary-support',
  FilterGroup = 'filter-group'
}

export type FilterTag =
  | ModifierType
  | ModifierMechanic
  | FilterTagExtra

export const FilterTag = {
  ...ModifierType,
  ...ModifierMechanic,
  ...FilterTagExtra
}
