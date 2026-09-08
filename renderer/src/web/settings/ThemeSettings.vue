<template>
    <div class="mb-4">
      <label class="block mb-1" for="theme-select">Theme</label>
      <select id="theme-select" v-model="theme" class="p-1 rounded bg-gray-700 w-56">
        <option v-for="option in themes" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
      <div class="flex flex-wrap gap-1 mt-2">
        <button type="button" class="px-2 py-1 rounded bg-gray-700" @click="refreshThemes()">Refresh</button>
        <button type="button" class="px-2 py-1 rounded bg-gray-700" @click="openFolder">Open themes folder</button>
        <button type="button" class="px-2 py-1 rounded bg-gray-700" @click="chooseImport">Import</button>
        <button type="button" class="px-2 py-1 rounded bg-gray-700" :disabled="theme === 'default'" @click="duplicateSelected">Duplicate</button>
        <input ref="importInput" class="hidden" type="file" accept=".css,text/css" @change="importSelected">
      </div>
      <div v-if="theme.startsWith('file:')" class="text-xs text-gray-400 mt-1">
        Loaded from <span class="font-mono">{{ theme.slice('file:'.length) }}</span>.
        User files shadow shipped themes with the same name.
      </div>
      <div v-if="selectedTheme?.info?.metadata.description" class="text-xs text-gray-300 mt-1">
        {{ selectedTheme.info.metadata.description }}
        <span v-if="selectedTheme.info.metadata.author">— {{ selectedTheme.info.metadata.author }}</span>
      </div>
      <ul v-if="selectedTheme?.info?.warnings.length" class="text-xs text-yellow-400 mt-1 list-disc ml-4">
        <li v-for="warning in selectedTheme.info.warnings" :key="warning">{{ warning }}</li>
      </ul>
      <div v-if="themeMessage" :class="themeMessage.error ? 'text-red-400' : 'text-green-500'" class="text-xs mt-1">
        {{ themeMessage.text }}
      </div>
    </div>
</template>
<script lang="ts">
import { defineComponent, computed, onBeforeUnmount, onMounted, ref, shallowRef, type PropType } from 'vue'
import { DEFAULT_THEME_OPTIONS, applyTheme, duplicateTheme, importTheme, loadThemeOptions, openThemeFolder, type ThemeOption, type AppTheme } from '../theme'
export default defineComponent({
  props: { config: { type: Object as PropType<{ theme: AppTheme }>, required: true } },
  setup (props) {
    const themes = shallowRef<ThemeOption[]>(DEFAULT_THEME_OPTIONS)
    const importInput = ref<HTMLInputElement | null>(null)
    const themeMessage = shallowRef<{ text: string, error: boolean } | null>(null)
    let refreshTimer: ReturnType<typeof setInterval> | undefined
    let themeFingerprint = ''

    async function refreshThemes (quiet = false) {
      try {
        const updated = await loadThemeOptions()
        const fingerprint = updated.map(option => `${option.value}:${option.info?.modifiedAt ?? 0}`).join('|')
        if (fingerprint !== themeFingerprint) {
          themes.value = updated
          themeFingerprint = fingerprint
          if (props.config.theme !== 'default' && !updated.some(option => option.value === props.config.theme)) {
            await applyTheme('default')
            themeMessage.value = { text: 'The selected theme is unavailable. Default is shown temporarily; your selection was kept.', error: true }
          } else if (props.config.theme !== 'default' && !await applyTheme(props.config.theme)) {
            themeMessage.value = { text: 'That theme could not be loaded. Default is shown temporarily; your selection was kept.', error: true }
          }
        }
        if (!quiet) themeMessage.value = { text: 'Theme list refreshed.', error: false }
      } catch (error) {
        if (!quiet) themeMessage.value = { text: (error as Error).message, error: true }
      }
    }

    onMounted(() => {
      refreshThemes(true)
      refreshTimer = setInterval(() => { refreshThemes(true) }, 2000)
    })
    onBeforeUnmount(() => clearInterval(refreshTimer))

    async function runThemeAction (action: () => Promise<{ theme: { filename: string }, warnings: string[] }>, success: string) {
      try {
        const result = await action()
        await refreshThemes(true)
        props.config.theme = `file:${result.theme.filename}`
        if (!await applyTheme(props.config.theme)) {
          themeMessage.value = { text: 'That theme could not be loaded. Default is shown temporarily; your selection was kept.', error: true }
          return
        }
        themeMessage.value = {
          text: result.warnings.length ? `${success} ${result.warnings.join(' ')}` : success,
          error: result.warnings.length > 0
        }
      } catch (error) {
        themeMessage.value = { text: (error as Error).message, error: true }
      }
    }

    return {
      themes,
      importInput,
      themeMessage,
      refreshThemes,
      selectedTheme: computed(() => themes.value.find(option => option.value === props.config.theme)),
      chooseImport () { importInput.value?.click() },
      async importSelected (event: Event) {
        const input = event.target as HTMLInputElement
        const file = input.files?.[0]
        if (file) await runThemeAction(() => importTheme(file), `Imported ${file.name}.`)
        input.value = ''
      },
      async duplicateSelected () {
        await runThemeAction(() => duplicateTheme(props.config.theme), 'Theme duplicated into the config folder.')
      },
      async openFolder () {
        try {
          await openThemeFolder()
          themeMessage.value = { text: 'Opened the themes folder.', error: false }
        } catch (error) {
          themeMessage.value = { text: (error as Error).message, error: true }
        }
      },
      theme: computed<typeof props.config.theme>({
        get () { return props.config.theme },
        async set (value) {
          props.config.theme = value
          if (!await applyTheme(value)) {
            themeMessage.value = { text: 'That theme could not be loaded. Default is shown temporarily; your selection was kept.', error: true }
          } else {
            themeMessage.value = null
          }
        }
      })
    }
  }
})
</script>
