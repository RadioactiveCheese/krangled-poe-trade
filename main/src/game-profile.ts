import { app, dialog, type MenuItemConstructorOptions } from 'electron'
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

export function gameMenu (active: Game): MenuItemConstructorOptions {
  return {
    label: 'Game',
    submenu: (['poe1', 'poe2'] as const).map(game => ({
      label: game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2',
      type: 'radio',
      checked: game === active,
      click: () => {
        if (game === active) return
        try {
          const directory = app.getPath('userData')
          fs.mkdirSync(directory, { recursive: true })
          fs.writeFileSync(path.join(directory, 'game.json.tmp'), JSON.stringify({ game }))
          fs.renameSync(path.join(directory, 'game.json.tmp'), path.join(directory, 'game.json'))
          app.relaunch()
          app.quit()
        } catch (error) {
          dialog.showErrorBox('Could not switch games', String(error))
        }
      }
    }))
  }
}
