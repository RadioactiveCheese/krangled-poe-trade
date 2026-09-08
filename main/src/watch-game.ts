import { app } from 'electron'
import { automaticGameSelection } from './game-detection'
import { gameWindowTitles, rememberGame, type Game } from './game-profile'

export async function watchGame (active: Game) {
  const { activeWindow, openWindows } = await import('get-windows')
  const options = { accessibilityPermission: false, screenRecordingPermission: false }
  const selection = automaticGameSelection(active, {
    activeWindow: () => activeWindow(options),
    openWindows: () => openWindows(options)
  }, gameWindowTitles, game => {
    rememberGame(game)
    app.relaunch()
    app.quit()
  })
  let stopped = false
  let timer: NodeJS.Timeout | undefined
  let lastError = ''
  app.on('before-quit', () => {
    stopped = true
    selection.stop()
    clearTimeout(timer)
  })
  async function poll () {
    try {
      await selection.poll()
      lastError = ''
    } catch (error) {
      const message = String(error)
      if (message !== lastError) console.error(`Automatic game detection: ${message}`)
      lastError = message
    }
    if (!stopped) timer = setTimeout(poll, 750)
  }
  await poll()
}
