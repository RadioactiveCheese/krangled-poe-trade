import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { selectedGame, gameWindowTitles, rememberGame, type Game } from './game-profile'
import { watchGame } from './watch-game'
import { identifyGame } from './game-detection'
import { activeWindowSync, openWindowsSync } from 'get-windows'

let devGame: Game | undefined
// Development uses an isolated profile; production never reads these flags.
if (process.env.KRANGLED_DEV_BUILD) {
  app.setPath('userData', app.getPath('userData') + '-dev')
  const requested = process.argv.find(arg => arg.startsWith('--dev-profile='))?.split('=')[1]
  if (requested === 'poe1' || requested === 'poe2') {
    devGame = requested
    rememberGame(requested)
  }
}

// Load exactly one runtime. Each game owns its parser, metadata, IPC schema,
// configuration and browser cache; the installer and updater remain shared.
let game = selectedGame()
if (!devGame) try {
  const options = { accessibilityPermission: false, screenRecordingPermission: false }
  const titles = gameWindowTitles()
  game = identifyGame(activeWindowSync(options), titles) ??
    openWindowsSync(options).map(window => identifyGame(window, titles)).find(Boolean) ?? game
  rememberGame(game)
} catch (error) {
  console.error('Initial game detection:', error)
}
if (game === 'poe2') {
  const sessionDirectory = path.join(app.getPath('userData'), 'poe2-session')
  fs.mkdirSync(sessionDirectory, { recursive: true })
  app.setPath('sessionData', sessionDirectory)
}
require(path.join(__dirname, game === 'poe2' ? 'poe2/main.js' : 'poe1.js'))
if (!devGame) void app.whenReady().then(() => watchGame(game)).catch(error => {
  console.error('Could not start automatic game detection:', error)
})
