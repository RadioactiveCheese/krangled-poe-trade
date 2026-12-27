import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

export type Game = 'poe1' | 'poe2'

export function selectedGame (): Game {
  try {
    const profile = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'game.json'), 'utf8'))
    return profile.game === 'poe2' ? 'poe2' : 'poe1'
  } catch {
    return 'poe1'
  }
}

export function rememberGame (game: Game) {
  const directory = app.getPath('userData')
  fs.mkdirSync(directory, { recursive: true })
  fs.writeFileSync(path.join(directory, 'game.json.tmp'), JSON.stringify({ game }))
  fs.renameSync(path.join(directory, 'game.json.tmp'), path.join(directory, 'game.json'))
}

export function gameWindowTitles (): Record<Game, string> {
  const titles = { poe1: 'Path of Exile', poe2: 'Path of Exile 2' }
  for (const game of ['poe1', 'poe2'] as const) {
    try {
      const file = game === 'poe1' ? 'apt-data/config.json' : 'apt-data/poe2/config.json'
      const config = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), file), 'utf8'))
      if (typeof config.windowTitle === 'string' && config.windowTitle.trim()) titles[game] = config.windowTitle
    } catch {}
  }
  return titles
}
