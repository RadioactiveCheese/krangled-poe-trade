import { createApp, watch } from 'vue'
import App from './web/App.vue'
import * as I18n from './web/i18n'
import * as Data from './assets/data'
import { initConfig, AppConfig } from './web/Config'
import { Host } from './web/background/IPC'

;(async function () {
  await initConfig()
  const i18nPlugin = await I18n.init(AppConfig().language)
  await Data.init(AppConfig().language)
  await Host.init()

  watch(() => AppConfig().language, async () => {
    await Data.loadForLang(AppConfig().language)
    await I18n.loadLang(AppConfig().language)
  })

  const root = import.meta.env.DEV && new URLSearchParams(location.search).has('dev-preview')
    ? (await import('./web/dev/PresentationPreview.vue')).default : App
  createApp(root, { config: AppConfig(), game: 'PoE 1' })
    .use(i18nPlugin)
    .mount('#app')
})()
