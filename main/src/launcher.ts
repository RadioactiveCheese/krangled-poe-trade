import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { selectedGame } from './game-profile'

// Load exactly one runtime. Each game owns its parser, metadata, IPC schema,
// configuration and browser cache; the installer and updater remain shared.
const game = selectedGame()
if (game === 'poe2') {
  const sessionDirectory = path.join(app.getPath('userData'), 'poe2-session')
  fs.mkdirSync(sessionDirectory, { recursive: true })
  app.setPath('sessionData', sessionDirectory)
}
require(path.join(__dirname, game === 'poe2' ? 'poe2/main.js' : 'poe1.js'))
