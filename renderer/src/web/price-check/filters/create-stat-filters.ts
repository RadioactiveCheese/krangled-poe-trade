import { ParsedItem, ItemRarity, ItemCategory } from '@/parser'
import { ACCESSORY } from '@/parser/meta'
import { ModifierType, ModifierMechanic, StatCalculated, statSourcesTotal, translateStatWithRoll } from '@/parser/modifiers'
import { getPropQuality, QUALITY_CHANGING_ENCHANT } from '@/parser/calc-q20'
import { percentRoll, percentRollDelta, roundRoll } from './util'
import { FilterTag, ItemHasEmptyModifier, StatFilter, FilterOrGroup } from './interfaces'
import { filterPseudo } from './pseudo'
import { applyRules as applyAtzoatlRules } from './pseudo/atzoatl-rules'
import { applyRules as applyMirroredTabletRules } from './pseudo/reflection-rules'
import { filterItemProp, filterBasePercentile, filterMemoryStrands, filterStoredExperience, BASE_PCTL_AFFECTED_IDS } from './pseudo/item-property'
import { mapProps, valdoBadMods, chartProps } from './pseudo/maps'
import { applyFlaskHybridMod } from './pseudo/flasks'
import { applyHeistRules } from './pseudo/heist'
import { filterTimelessJewelKeystones } from './pseudo/timeless-jewel'
import { decodeOils, applyAnointmentRules } from './pseudo/anointments'
import { StatBetter } from '@/assets/data'

export interface FiltersCreationContext {
  readonly item: ParsedItem
  readonly searchInRange: number
  filters: StatFilter[]
  statsByType: StatCalculated[]
}

export function createExactStatFilters (
  item: ParsedItem,
  statsByType: StatCalculated[],
  opts: { searchStatRange: number, mode?: 'props' | 'bulk' }
): StatFilter[] {
  if (
    item.info.area?.blighted ||
    item.category === ItemCategory.Invitation
  ) return []
  const keepByType = [ModifierType.Pseudo, ModifierType.Fractured, ModifierType.Enchant, ModifierType.Necropolis, ModifierType.Imbued]
  const isChart = item.category === ItemCategory.Chart

  if (
    !item.influences.length &&
    !item.isFractured &&
    item.category !== ItemCategory.Tincture &&
    item.category !== ItemCategory.Idol &&
    !isChart
  ) {
    keepByType.push(ModifierType.Implicit)
  }

  if (item.rarity === ItemRarity.Magic && (
    item.category !== ItemCategory.ClusterJewel &&
    item.category !== ItemCategory.Map &&
    !isChart &&
    item.category !== ItemCategory.HeistContract &&
    item.category !== ItemCategory.HeistBlueprint &&
    item.category !== ItemCategory.Sentinel
  )) {
    keepByType.push(ModifierType.Explicit)
  } else if (item.rarity === ItemRarity.Rare && (
    item.category === ItemCategory.Idol ||
    isChart
  )) {
    keepByType.push(ModifierType.Explicit)
  }

  if (item.category === ItemCategory.Flask) {
    keepByType.push(ModifierType.Crafted)
  }

  const ctx: FiltersCreationContext = {
    item,
    searchInRange: (item.category !== ItemCategory.Map && !isChart)
      ? Math.min(2, opts.searchStatRange)
      : opts.searchStatRange,
    filters: [],
    statsByType: statsByType.filter(calc =>
      keepByType.includes(calc.type) ||
      calc.sources.some(({ modifier }) => modifier.info.mechanic === ModifierMechanic.RareOnly))
  }

  if (isChart) {
    ctx.statsByType = ctx.statsByType.filter(calc =>
      calc.stat.ref !== "#% increased Dead Man's Sulphur found in this Area"
    )
  }

  filterBasePercentile(ctx)
  filterMemoryStrands(ctx)
  filterStoredExperience(ctx)
  mapProps(opts.mode === 'bulk', ctx)
  chartProps(opts.mode === 'bulk', ctx)
  valdoBadMods(ctx)

  ctx.filters.push(
    ...ctx.statsByType.map(mod => calculatedStatToFilter(mod, ctx.searchInRange, item))
  )

  if (item.info.refName === 'Chronicle of Atzoatl') {
    applyAtzoatlRules(ctx.filters)
    return ctx.filters
  }
  if (item.info.refName === 'Mirrored Tablet') {
    applyMirroredTabletRules(ctx.filters)
    return ctx.filters
  }
  if (isChart) {
    for (const filter of ctx.filters) {
      filter.disabled = true
    }
    return ctx.filters
  }

  for (const filter of ctx.filters) {
    if (filter.not) continue
    if (item.category !== ItemCategory.Map) filter.hidden = undefined
    else if (item.rarity === ItemRarity.Unique && !item.isCorrupted &&
      filter.tag === FilterTag.Implicit && !filter.roll?.bounds
    ) {
      // Exact map searches do not run the unique-property finalization path.
      // Keep their constant ordinary implicits hidden as well.
      filter.hidden ??= 'filters.hide_const_roll'
    }

    if (filter.tag === FilterTag.Explicit) {
      filter.disabled = !filter.sources.some(source =>
        source.modifier.info.tier != null &&
        source.modifier.info.tier <= 2
      )
    } else if (filter.tag !== FilterTag.Property && filter.tag !== FilterTag.Pseudo) {
      filter.disabled = Boolean(filter.hidden)
    }

    if (filter.statRef === '# uses remaining') {
      filter.roll!.min = filter.roll!.value
      filter.roll!.default.min = filter.roll!.value
      filter.roll!.default.max = filter.roll!.value
    }
  }

  if (item.category === ItemCategory.ClusterJewel) {
    applyClusterJewelRules(ctx.filters, true)
  } if (
    item.category === ItemCategory.HeistContract ||
    item.category === ItemCategory.HeistBlueprint
  ) {
    applyHeistRules(ctx)
  } else if (item.category === ItemCategory.Flask) {
    applyFlaskRules(ctx.filters)
    applyFlaskHybridMod(ctx)
    // Magic flasks only use this preset, which never reaches finalFilterTweaks
    pushHasEmptyModifier(ctx)
  } else if (
    item.category === ItemCategory.MemoryLine ||
    item.category === ItemCategory.SanctumRelic ||
    item.category === ItemCategory.Charm
  ) {
    enableAllFilters(ctx.filters)
  } else if (item.category === ItemCategory.Idol) {
    enableGoodRolledFilters(ctx.filters, 0.66)
  }

  return ctx.filters
}

export function initUiModFilters (
  item: ParsedItem,
  opts: {
    searchStatRange: number
  }
): FilterOrGroup[] {
  const ctx: FiltersCreationContext = {
    item,
    filters: [],
    searchInRange: (item.rarity === ItemRarity.Normal) ? 100 : opts.searchStatRange,
    statsByType: item.statsByType.map(calc => {
      if (calc.type === ModifierType.Fractured && calc.stat.trade.ids[ModifierType.Explicit]) {
        return { ...calc, type: ModifierType.Explicit }
      } else {
        return calc
      }
    })
  }

  filterItemProp(ctx)
  if (item.rarity === ItemRarity.Unique) {
    filterBasePercentile(ctx)
  }
  filterMemoryStrands(ctx, 'hide_memory_strands')
  if (item.info.refName !== 'Split Personality') {
    filterPseudo(ctx)
  }

  const keystones = item.info.unique?.base === 'Timeless Jewel'
    ? filterTimelessJewelKeystones(ctx)
    : undefined

  if (!item.isCorrupted && !item.isMirrored) {
    ctx.statsByType = ctx.statsByType.filter(mod => mod.type !== ModifierType.Fractured)
    ctx.statsByType.push(...item.statsByType.filter(mod => mod.type === ModifierType.Fractured))
  }

  if (item.isVeiled) {
    ctx.statsByType = ctx.statsByType.filter(mod => mod.type !== ModifierType.Veiled)
  }

  ctx.filters.push(
    ...ctx.statsByType.map(mod => calculatedStatToFilter(mod, ctx.searchInRange, item))
  )

  if (item.isVeiled) {
    ctx.filters.forEach(filter => { filter.disabled = true })
  }

  finalFilterTweaks(ctx)

  return keystones ? [...ctx.filters, keystones] : ctx.filters
}

export function calculatedStatToFilter (
  calc: StatCalculated,
  percent: number,
  item: ParsedItem
): StatFilter {
  const { stat, sources, type } = calc
  let filter: StatFilter

  if (stat.trade.option) {
    filter = {
      tradeId: stat.trade.ids[type],
      statRef: stat.ref,
      text: sources[0].stat.translation.string,
      tag: (type === ModifierType.Enchant)
        ? FilterTag.Enchant
        : FilterTag.Variant,
      reminderText: sources[0].stat.stat.reminderText,
      sources: sources,
      option: {
        value: sources[0].contributes!.value
      },
      disabled: false
    }
  }

  const roll = statSourcesTotal(
    calc.sources,
    (item.info.refName === 'Mirrored Tablet') ? 'max' : 'sum'
  )
  const translation = translateStatWithRoll(calc, roll)

  filter ??= {
    tradeId: stat.trade.ids[type],
    statRef: stat.ref,
    text: translation.string,
    tag: type,
    oils: decodeOils(calc),
    reminderText: sources.find(({ stat }) => stat.stat.reminderText != null)?.stat.stat.reminderText,
    sources: sources,
    roll: undefined,
    disabled: true
  }

  if (calc.stat.better === StatBetter.NotComparable) {
    if (type !== ModifierType.Enchant) {
      filter.tag = FilterTag.Variant
    }
    if (!filter.oils) {
      filter.disabled = false
    }
  }

  if (type === ModifierType.Explicit && item.info.unique) {
    if (item.info.unique.fixedStats) {
      if (!item.info.unique.fixedStats.includes(filter.statRef)) {
        filter.tag = FilterTag.Variant
      }
    } else if (sources.some(source =>
      source.modifier.info.generation === 'prefix' ||
      source.modifier.info.generation === 'suffix'
    )) {
      filter.tag = FilterTag.Variant
    }
  }
  if (type === ModifierType.Implicit || type === ModifierType.Explicit) {
    const mechanic = sources.find(source => source.modifier.info.mechanic)?.modifier.info.mechanic
    if (mechanic) filter.tag = mechanic
  }

  if (roll && !filter.option) {
    if (item.rarity === ItemRarity.Magic && (
      item.isUnmodifiable || item.isCorrupted || item.isMirrored
    )) {
      percent = 0
    } else if (
      item.rarity === ItemRarity.Unique ||
      (item.rarity === ItemRarity.Magic && item.category === ItemCategory.Jewel) ||
      calc.sources.some(({ modifier }) => modifier.info.tier === 1 && modifier.info.type === ModifierType.Fractured)
    ) {
      const perfectRoll = (
        (calc.stat.better === StatBetter.PositiveRoll && roll.value >= roll.max) ||
        (calc.stat.better === StatBetter.NegativeRoll && roll.value <= roll.min)
      )
      if (perfectRoll) {
        percent = 0
      }
    }

    let goodness: number | undefined
    if (calc.stat.better !== StatBetter.NotComparable) {
      if (roll.min === roll.max) {
        goodness = 1
      } else {
        goodness = (roll.value - roll.min) / (roll.max - roll.min)
        if (calc.stat.better === StatBetter.NegativeRoll) {
          goodness = 1 - goodness
        }
      }
    }

    const dp =
    calc.stat.dp ||
    calc.sources.some(s => s.stat.stat.ref === calc.stat.ref && s.stat.roll?.dp)

    const filterBounds = {
      min: percentRoll(roll.min, -0, Math.floor, dp),
      max: percentRoll(roll.max, +0, Math.ceil, dp)
    }

    const filterDefault = (calc.stat.better === StatBetter.NotComparable)
      ? { min: roll.value, max: roll.value }
      : (item.rarity === ItemRarity.Unique)
          ? {
              min: percentRollDelta(roll.value, (roll.max - roll.min), -percent, Math.floor, dp),
              max: percentRollDelta(roll.value, (roll.max - roll.min), +percent, Math.ceil, dp)
            }
          : {
              min: percentRoll(roll.value, -percent, Math.floor, dp),
              max: percentRoll(roll.value, +percent, Math.ceil, dp)
            }
    filterDefault.min = Math.max(filterDefault.min, filterBounds.min)
    filterDefault.max = Math.min(filterDefault.max, filterBounds.max)

    filter.roll = {
      value: roundRoll(roll.value, dp),
      min: undefined,
      max: undefined,
      default: filterDefault,
      bounds: (roll.min !== roll.max && calc.stat.better !== StatBetter.NotComparable)
        ? filterBounds
        : undefined,
      dp: dp,
      isNegated: false,
      tradeInvert: calc.stat.trade.inverted,
      goodness
    }

    filterFillMinMax(filter.roll, calc.stat.better)

    if (translation.negate) {
      filterAdjustmentForNegate(filter.roll)
    }
  }

  return filter
}

function hideNotVariableStat (filter: StatFilter, item: ParsedItem) {
  if (item.rarity !== ItemRarity.Unique || (
    filter.tag !== FilterTag.Explicit &&
    filter.tag !== FilterTag.Property
  )) return

  // Scalable rolls remain relevant on corrupted uniques even when their
  // uncorrupted values are constant.
  if (item.isCorrupted && filter.sources.some(source => source.stat.roll && !source.stat.roll.unscalable)) {
    filter.disabled = false
    return
  }

  if (item.quality && ACCESSORY.has(item.category!) &&
    filter.sources.some(source => source.modifier.info.rollIncr && !source.stat.roll?.unscalable)
  ) return

  if (!filter.roll) {
    filter.hidden = 'filters.hide_const_roll'
    filter.disabled = true
  } else if (!filter.roll.bounds) {
    filter.roll.min = undefined
    filter.roll.max = undefined
    filter.hidden = 'filters.hide_const_roll'
    filter.disabled = true
  } else if (
    BASE_PCTL_AFFECTED_IDS.includes(filter.tradeId[0]) &&
    filter.sources.every(source => source.stat.roll?.min === source.stat.roll?.max) &&
    getPropQuality(item) < 21
  ) {
    filter.roll.min = undefined
    filter.roll.max = undefined
    filter.hidden = 'filters.hide_variable_by_base_percentile_only'
    filter.disabled = true
  }

  if (item.isFoulborn && (
    filter.tag === FilterTag.Explicit ||
    (filter.tag === FilterTag.Property && filter.sources.length)
  )) {
    // some mod not being replaced with foulborn one can be important
    filter.hidden = undefined
    filter.disabled = false
  }
}

function filterFillMinMax (
  roll: NonNullable<StatFilter['roll']>,
  better: StatBetter
) {
  switch (better) {
    case StatBetter.PositiveRoll:
      roll.min = roll.default.min
      break
    case StatBetter.NegativeRoll:
      roll.max = roll.default.max
      break
    case StatBetter.NotComparable:
      roll.min = roll.default.min
      roll.max = roll.default.max
      break
  }
}

function filterAdjustmentForNegate (
  roll: NonNullable<StatFilter['roll']>
) {
  roll.tradeInvert = !roll.tradeInvert
  roll.isNegated = true
  const swap = JSON.parse(JSON.stringify(roll)) as typeof roll

  if (swap.bounds && roll.bounds) {
    roll.bounds.min = -1 * swap.bounds.max
    roll.bounds.max = -1 * swap.bounds.min
  }

  roll.default.min = -1 * swap.default.max
  roll.default.max = -1 * swap.default.min

  roll.value = -1 * swap.value
  roll.min = (typeof swap.max === 'number')
    ? -1 * swap.max
    : undefined
  roll.max = (typeof swap.min === 'number')
    ? -1 * swap.min
    : undefined
}

function finalFilterTweaks (ctx: FiltersCreationContext) {
  const { item } = ctx

  if (item.category === ItemCategory.ClusterJewel && item.rarity !== ItemRarity.Unique) {
    applyClusterJewelRules(ctx.filters, false)
  } else if (item.category === ItemCategory.Flask) {
    applyFlaskRules(ctx.filters)
    applyFlaskHybridMod(ctx)
  }

  pushHasEmptyModifier(ctx)

  if (item.category === ItemCategory.Amulet || item.category === ItemCategory.Ring) {
    applyAnointmentRules(ctx.filters, ctx.item)
  }

  for (const filter of ctx.filters) {
    hideNotVariableStat(filter, item)

    if (filter.tag === FilterTag.Enchant) {
      if (QUALITY_CHANGING_ENCHANT.includes(filter.statRef)) {
        filter.hidden = 'filters.hide_enchant_meta_stat'
        filter.disabled = true
      }
    } else if (filter.tag === FilterTag.Fractured) {
      const mod = ctx.item.statsByType.find(mod => mod.stat.ref === filter.statRef)!
      if (mod.stat.trade.ids[ModifierType.Explicit]) {
        // hide only if fractured mod has corresponding explicit variant
        filter.hidden = 'filters.hide_for_crafting'
      }
    } else if (filter.sources[0]?.stat.stat.jewelleryQuality) {
      filter.hidden = 'filters.hide_jewellery_quality'
    } else if (filter.tag === FilterTag.Implicit) {
      if (item.rarity === ItemRarity.Unique && !item.isCorrupted && item.category !== ItemCategory.Jewel && !filter.roll?.bounds) {
        filter.hidden = 'filters.hide_unique_base_implicit'
        filter.disabled = true
      }
    } else if (
      filter.tag === FilterTag.Foulborn ||
      filter.tag === FilterTag.Vestigial ||
      filter.tag === FilterTag.Variant
    ) {
      filter.disabled = false
    }
  }

  const basePercentile = ctx.filters.find(filter => filter.tradeId[0] === 'item.base_percentile')
  if (basePercentile && item.rarity === ItemRarity.Unique && ctx.filters.some(filter =>
    BASE_PCTL_AFFECTED_IDS.includes(filter.tradeId[0]) && !filter.hidden)) {
    basePercentile.hidden = 'filters.hide_redundant'
    basePercentile.disabled = true
  }

  if (item.rarity === ItemRarity.Unique) {
    const countVisible = ctx.filters.reduce((cnt, filter) => filter.hidden ? cnt : cnt + 1, 0)
    if (countVisible <= 3) {
      enableAllFilters(ctx.filters)
    }
  }
}

function applyClusterJewelRules (filters: StatFilter[], exact: boolean) {
  for (const filter of filters) {
    if (filter.statRef === '# Added Passive Skills are Jewel Sockets') {
      filter.hidden = 'filters.hide_const_roll'
      filter.disabled = true
    }

    // https://www.poewiki.net/wiki/Cluster_Jewel#Optimal_passive_skill_amounts
    if (filter.statRef === 'Adds # Passive Skills') {
      filter.disabled = false

      // 4 is [_, 5]
      if (filter.roll!.value === 4) {
        filter.roll!.max = 5
      // 5 is [5, 5] (and [_, 5] for Rare jewel)
      } else if (filter.roll!.value === 5 && exact) {
        filter.roll!.min = filter.roll!.default.min
      // 3, 6, 10, 11, 12 are [n, _]
      } else if (
        filter.roll!.value === 3 ||
        filter.roll!.value === 6 ||
        filter.roll!.value === 10 ||
        filter.roll!.value === 11 ||
        filter.roll!.value === 12
      ) {
        filter.roll!.min = filter.roll!.default.min
        filter.roll!.max = undefined
      }
      // else 2, 5(Rare), 8, 9 are [_ , n]
    }
  }
}

function applyFlaskRules (filters: StatFilter[]) {
  const usedEnkindling = filters.find(filter => filter.statRef === 'Gains no Charges during Flask Effect')
  for (const filter of filters) {
    if (filter.tag === FilterTag.Enchant && !usedEnkindling) {
      filter.hidden = 'hide_harvest_and_instilling'
      filter.disabled = true
    }
  }
}

function pushHasEmptyModifier (ctx: FiltersCreationContext) {
  const hasEmptyModifier = showHasEmptyModifier(ctx)
  if (hasEmptyModifier === false) return

  ctx.filters.push({
    tradeId: ['item.has_empty_modifier'],
    text: '1 Empty or Crafted Modifier',
    statRef: '1 Empty or Crafted Modifier',
    disabled: true,
    // a flask has only two affixes, so the open one is much of its value
    hidden: (ctx.item.category === ItemCategory.Flask) ? undefined : 'filters.hide_empty_mod',
    tag: FilterTag.Pseudo,
    sources: [],
    option: {
      value: hasEmptyModifier
    }
  })
}

/** How many prefixes, and how many suffixes, the item can have. */
function affixesPerSide (item: ParsedItem): number | undefined {
  if (item.rarity === ItemRarity.Rare) return 3
  if (item.rarity === ItemRarity.Magic && item.category === ItemCategory.Flask) return 1
}

// TODO
// +1 Prefix Modifier allowed
// -1 Suffix Modifier allowed
function showHasEmptyModifier (ctx: FiltersCreationContext): ItemHasEmptyModifier | false {
  const { item } = ctx

  const perSide = affixesPerSide(item)
  if (!perSide || item.isCorrupted || item.isMirrored) return false

  const randomMods = item.newMods.filter(mod =>
    mod.info.type === ModifierType.Explicit ||
    mod.info.type === ModifierType.Fractured ||
    mod.info.type === ModifierType.Veiled ||
    mod.info.type === ModifierType.Crafted)

  const craftedMod = randomMods.find(mod => mod.info.type === ModifierType.Crafted)

  if (
    (randomMods.length === perSide * 2 - 1 && !craftedMod) ||
    (randomMods.length === perSide * 2 && craftedMod)
  ) {
    let prefixes = randomMods.filter(mod => mod.info.generation === 'prefix').length
    let suffixes = randomMods.filter(mod => mod.info.generation === 'suffix').length

    if (craftedMod) {
      if (craftedMod.info.generation === 'prefix') {
        prefixes -= 1
      } else {
        suffixes -= 1
      }
    }

    if (prefixes === perSide - 1) return ItemHasEmptyModifier.Prefix
    if (suffixes === perSide - 1) return ItemHasEmptyModifier.Suffix
  }

  return false
}

function enableAllFilters (filters: StatFilter[]) {
  for (const filter of filters) {
    if (!filter.hidden) {
      filter.disabled = false
    }
  }
}

function enableGoodRolledFilters (filters: StatFilter[], abovePct: number) {
  for (const filter of filters) {
    if (filter.hidden) continue
    if (!filter.roll || filter.roll.goodness == null) {
      filter.disabled = false
      continue
    }

    if (filter.roll.goodness >= abovePct) {
      filter.disabled = false
    }
  }
}
