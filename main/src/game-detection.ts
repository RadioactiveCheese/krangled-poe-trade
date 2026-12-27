import type { Game } from './game-profile'

export interface GameWindowInfo {
  title: string
  owner: { name: string, path?: string }
}

export function identifyGame (
  window: GameWindowInfo | undefined,
  titles: Record<Game, string>
): Game | undefined {
  if (!window) return
  const { title, owner } = window
  const executable = (owner.path ?? '').replaceAll('\\', '/').split('/').pop() ?? ''
  const gameProcess = /^(?:pathofexile(?:2)?(?:_x64)?(?:steam|egs)?(?:_x64)?\.exe|path of exile(?: 2)?(?:\.app)?)$/i.test(executable) ||
    /^path ?of ?exile(?: ?2)?(?:(?:_x64)?(?:steam|egs)?(?:_x64)?\.exe|\.app)?$/i.test(owner.name)

  // Custom titles also support streaming clients. Default titles require a
  // game process, so a browser tab about PoE cannot select another profile.
  const matches = (['poe1', 'poe2'] as const).filter(game =>
    title === titles[game] && (gameProcess || titles[game] !== (game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2'))
  )
  if (matches.length === 1) return matches[0]
  if (!gameProcess) return

  // macOS can expose process identity without screen-recording permission.
  if (/(?:^|[/\\])path ?of ?exile ?2(?:[/\\.]|$)/i.test(owner.path ?? '') ||
      /^path ?of ?exile ?2/i.test(owner.name)) return 'poe2'
  if (/(?:^|[/\\])path ?of ?exile(?:[/\\.]|$)/i.test(owner.path ?? '') ||
      /^path ?of ?exile(?:steam|egs)?(?:\.exe|\.app)?$/i.test(owner.name)) return 'poe1'
}

export interface WindowReader {
  activeWindow: () => Promise<GameWindowInfo | undefined>
  openWindows: () => Promise<GameWindowInfo[]>
}

export function automaticGameSelection (
  active: Game,
  windows: WindowReader,
  titles: () => Record<Game, string>,
  switchGame: (game: Game) => void
) {
  let initial = true
  let stopped = false
  let polling = false
  return {
    stop () { stopped = true },
    async poll () {
      if (stopped || polling) return
      polling = true
      try {
        const names = titles()
        let detected = identifyGame(await windows.activeWindow(), names)
        if (initial && !detected) {
          // At startup, find a running game even if the launcher has focus.
          // The provider returns windows from front to back.
          detected = (await windows.openWindows()).map(window => identifyGame(window, names)).find(Boolean)
        }
        initial = false
        if (!stopped && detected && detected !== active) {
          switchGame(detected)
          stopped = true
        }
      } finally {
        polling = false
      }
    }
  }
}
