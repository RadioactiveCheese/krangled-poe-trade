<template>
  <PresentationPreview :config="config" game="PoE 2">
    <TooltipItem v-for="(result, index) in results" :key="index" :result="result" />
  </PresentationPreview>
</template>
<script setup lang="ts">
import PresentationPreview from '@krangled/web/dev/PresentationPreview.vue'
import TooltipItem from '../price-check/trade/TooltipItem.vue'
import { __testExports, type PricingResult } from '../price-check/trade/pathofexile-trade'
import items from './tooltip-items.json'
import type { AppTheme } from '@krangled/web/theme'
defineProps<{ config: { theme: AppTheme } }>()
const results = items.map((item: Parameters<typeof __testExports.parseFetchResult>[0]) => ({ displayItem: __testExports.parseFetchResult(item as Parameters<typeof __testExports.parseFetchResult>[0]) }) as PricingResult)
</script>
