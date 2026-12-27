<template>
  <KrangledTooltip :result="sharedResult">
    <template #item-image>
      <UiDetailedItemImg v-if="result.displayItem?.icon"
        :icon="result.displayItem.icon.url" :item-width="result.displayItem.icon.w"
        :item-height="result.displayItem.icon.h" :sockets="result.displayItem.sockets" />
    </template>
  </KrangledTooltip>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KrangledTooltip from '@krangled/web/price-check/trade/TooltipItem.vue'
import UiDetailedItemImg from '@/web/ui/UiDetailedItemImg.vue'
import type { PricingResult } from './pathofexile-trade'
import type { DisplayItemLine } from '@krangled/web/price-check/trade/trade-tooltip'
const props = defineProps<{ result: PricingResult }>()
const { t } = useI18n()
const percentProperties = new Set(['item.crit', 'item.map_pack_size', 'item.map_magic_monsters', 'item.map_rare_monsters', 'item.map_drop_chance', 'item.map_item_rarity', 'item.map_gold'])
function translate(lines?: DisplayItemLine[]) {
  return lines?.map(line => {
    if (!line.text.startsWith('item.')) return line
    let text = t(line.text)
    if (percentProperties.has(line.text)) text = text.slice(0, text.lastIndexOf(' ')) + ' '
    return { ...line, text }
  })
}
const sharedResult = computed(() => {
  const item = props.result.displayItem
  if (!item) return {}
  return { displayItem: { ...item, nameBlock: translate(item.nameBlock), itemProps: translate(item.itemProps), itemTags: translate(item.itemTags) } }
})
</script>
