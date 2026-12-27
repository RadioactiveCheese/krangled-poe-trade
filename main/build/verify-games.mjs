import assert from 'node:assert/strict'
import path from 'node:path'
import { listPackage, statFile } from '@electron/asar'

/** @param {import('app-builder-lib').AfterPackContext} context */
export default function verifyGames (context) {
  const archive = path.join(context.packager.getResourcesDir(context.appOutDir), 'app.asar')
  const files = new Set(listPackage(archive).map(file => file.replaceAll('\\', '/')))
  const required = [
    'main.js', 'poe1.js', 'vision.js', 'poe2/main.js', 'poe2/vision.js',
    'index.html', 'poe2/index.html', 'licenses/exiled-exchange-2/LICENSE',
    'node_modules/get-windows/index.js'
  ]
  for (const prefix of ['', 'poe2/']) {
    required.push(`${prefix}themes/default.css`, `${prefix}themes/vaal-corruption.css`, `${prefix}images/item-display/runic-rare-double-left.png`)
    const languages = ['en', 'ru', 'cmn-Hant', 'ko']
    if (prefix === 'poe2/') languages.push('de', 'es', 'fr', 'ja', 'pt', 'th')
    for (const language of languages) {
      for (const name of ['items.ndjson', 'stats.ndjson', 'items-name.index.bin', 'items-ref.index.bin', 'stats-matcher.index.bin', 'stats-ref.index.bin']) {
        required.push(`${prefix}data/${language}/${name}`)
      }
    }
  }
  for (const file of required) {
    assert.ok(files.has(`/${file}`), `Packaged application is missing ${file}`)
    assert.ok(statFile(archive, path.normalize(file)).size > 0, `Packaged file is empty: ${file}`)
  }
}
