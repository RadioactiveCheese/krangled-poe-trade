<template>
  <main class="h-screen overflow-auto bg-gray-900 text-gray-100 p-6">
    <div class="flex items-center gap-4 mb-4"><h1 class="text-xl">Krangled · {{ game }} · Presentation preview</h1><a class="btn" href="/">Application</a></div>
    <ThemeSettings :config="config" />
    <button class="btn mb-4" @click="makeupViewEnabled = !makeupViewEnabled">Item makeup: {{ makeupViewEnabled ? 'On' : 'Off' }}</button>
    <div class="flex flex-col items-start gap-5"><slot><TooltipItem :result="result" /></slot></div>
  </main>
</template>
<script setup lang="ts">
import ThemeSettings from '../settings/ThemeSettings.vue'
import TooltipItem from '../price-check/trade/TooltipItem.vue'
import { makeupViewEnabled, parseFetchResult } from '../price-check/trade/trade-tooltip'
import type { AppTheme } from '../theme'
defineProps<{ config: { theme: AppTheme }, game?: string }>()
const result = {
  displayItem: parseFetchResult({
    item: {
      name: 'Krangled Mantle',
      typeLine: 'Vaal Regalia',
      rarity: 'Rare',
      frameType: 2,
      ilvl: 86,
      influences: { shaper: true, elder: true },
      explicitMods: [
        { description: '+120 to maximum Energy Shield', mods: [{ name: 'Incandescent', tier: 'P1', level: 84, magnitudes: [{ min: 110, max: 135 }] }] },
        { description: '+45% to Fire Resistance', mods: [{ name: 'of the Extremely Long Modifier Name', tier: 'S1', level: 84, magnitudes: [{ min: 42, max: 48 }] }] }
      ],
      extended: { es: 725, base_defence_percentile: 98 }
    }
  })
}
</script>
