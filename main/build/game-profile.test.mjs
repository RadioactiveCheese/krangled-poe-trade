import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const require = createRequire(import.meta.url)
function fixture (t, focusedWindow) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'krangled-game-test-'))
  t.after(() => {
    assert.equal(path.dirname(directory), os.tmpdir())
    assert.ok(path.basename(directory).startsWith('krangled-game-test-'))
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const events = []
  const app = {
    getPath: () => directory,
    setPath: (name, value) => events.push([name, value]),
    whenReady: () => new Promise(() => {}),
    relaunch: () => events.push('relaunch'),
    quit: () => events.push('quit')
  }
  function load (source) {
    const output = buildSync({
      entryPoints: [source], bundle: true, write: false,
      platform: 'node', format: 'cjs', packages: 'external',
      tsconfig: 'tsconfig.json', external: ['electron']
    }).outputFiles[0].text
    const module = { exports: {} }
    vm.runInNewContext(output, {
      module, exports: module.exports, process: { env: {} },
      __dirname: path.join(directory, 'bundle'),
      require: name => name === 'get-windows' ? {
        activeWindowSync: () => focusedWindow,
        openWindowsSync: () => []
      } : name === 'electron' ? {
        app, dialog: { showErrorBox: (...args) => events.push(args) }
      } : name.startsWith(path.join(directory, 'bundle')) ? events.push(name) : require(name)
    })
    return module.exports
  }
  return { directory, events, load }
}

test('remembered game is a startup hint and corrupted hints default to PoE 1', t => {
  const { directory, load } = fixture(t)
  const { selectedGame, rememberGame } = load('src/game-profile.ts')
  assert.equal(selectedGame(), 'poe1')
  rememberGame('poe2')
  assert.equal(selectedGame(), 'poe2')
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'game.json'))).game, 'poe2')
  fs.writeFileSync(path.join(directory, 'game.json'), '{broken')
  assert.equal(selectedGame(), 'poe1')
})

test('launcher loads exactly one runtime and isolates the PoE 2 browser cache', t => {
  const { directory, events, load } = fixture(t)
  load('src/launcher.ts')
  assert.deepEqual(events, [path.join(directory, 'bundle/poe1.js')])
  events.length = 0
  fs.writeFileSync(path.join(directory, 'game.json'), '{"game":"poe2"}')
  load('src/launcher.ts')
  assert.equal(events[0][0], 'sessionData')
  assert.equal(events[0][1], path.join(directory, 'poe2-session'))
  assert.equal(events[1], path.join(directory, 'bundle/poe2/main.js'))
  assert.equal(events.length, 2)
})

test('launcher selects the focused game before loading a runtime, overriding the saved hint', t => {
  const { directory, events, load } = fixture(t, {
    title: 'Path of Exile 2', owner: { name: 'PathOfExileSteam.exe', path: 'C:\\Games\\PathOfExileSteam.exe' }
  })
  fs.writeFileSync(path.join(directory, 'game.json'), '{"game":"poe1"}')
  load('src/launcher.ts')
  assert.equal(events[1], path.join(directory, 'bundle/poe2/main.js'))
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory, 'game.json'))).game, 'poe2')
})

test('PoE 2 configuration saves cannot overwrite an existing PoE 1 profile', async t => {
  const { directory, load } = fixture(t)
  const { ConfigStore: Poe1Store } = load('src/host-files/ConfigStore.ts')
  const { ConfigStore: Poe2Store } = load('../poe2/main/src/host-files/ConfigStore.ts')
  const server = { onEventAnyClient () {} }
  const poe1 = new Poe1Store(server)
  const poe2 = new Poe2Store(server)
  const first = JSON.stringify({ leagueId: 'PoE 1 league', overlayKey: 'Shift + Space', windowTitle: 'PoE One Stream' })
  const second = JSON.stringify({ leagueId: 'PoE 2 league', overlayKey: 'Ctrl + Space', windowTitle: 'PoE Two Stream' })
  await poe1.save(first, false)
  assert.equal(await poe2.load(), null)
  await poe2.save(second, false)
  assert.equal(await poe1.load(), first)
  assert.equal(await poe2.load(), second)
  const { gameWindowTitles } = load('src/game-profile.ts')
  assert.equal(gameWindowTitles().poe1, 'PoE One Stream')
  assert.equal(gameWindowTitles().poe2, 'PoE Two Stream')
  assert.ok(fs.existsSync(path.join(directory, 'apt-data/config.json')))
  assert.ok(fs.existsSync(path.join(directory, 'apt-data/poe2/config.json')))
})

const titles = { poe1: 'Path of Exile', poe2: 'Path of Exile 2' }
const gameWindow = game => ({
  title: titles[game], owner: { name: 'PathOfExileSteam.exe', path: 'C:\\Games\\PathOfExileSteam.exe' }
})
const browser = { title: 'Path of Exile 2', owner: { name: 'Chrome', path: 'C:\\Chrome\\chrome.exe' } }

test('recognizes both games and custom titles without mistaking browser pages for games', t => {
  const { load } = fixture(t)
  const { identifyGame } = load('src/game-detection.ts')
  assert.equal(identifyGame(gameWindow('poe1'), titles), 'poe1')
  assert.equal(identifyGame(gameWindow('poe2'), titles), 'poe2')
  assert.equal(identifyGame(browser, titles), undefined)
  assert.equal(identifyGame(undefined, titles), undefined)
  assert.equal(identifyGame({ title: '', owner: { name: 'Path of Exile 2', path: '/Applications/Path of Exile 2.app' } }, titles), 'poe2')
  assert.equal(identifyGame({ title: 'My stream', owner: { name: 'GeForce NOW', path: '' } }, { ...titles, poe2: 'My stream' }), 'poe2')
})

test('finds the running game at startup even when the launcher has focus', async t => {
  const { load } = fixture(t)
  const { automaticGameSelection } = load('src/game-detection.ts')
  const switches = []
  const selector = automaticGameSelection('poe1', {
    activeWindow: async () => browser,
    openWindows: async () => [browser, gameWindow('poe2')]
  }, () => titles, game => switches.push(game))
  await selector.poll()
  await selector.poll()
  assert.deepEqual(switches, ['poe2'])
})

test('follows the focused game while preserving the current profile in the overlay and other apps', async t => {
  const { load } = fixture(t)
  const { automaticGameSelection } = load('src/game-detection.ts')
  let focused = gameWindow('poe1')
  const switches = []
  const selector = automaticGameSelection('poe1', {
    activeWindow: async () => focused,
    openWindows: async () => [gameWindow('poe1'), gameWindow('poe2')]
  }, () => titles, game => switches.push(game))
  await selector.poll()
  focused = browser
  await selector.poll()
  focused = { title: 'Krangled PoE Trade', owner: { name: 'Krangled PoE Trade', path: 'C:\\Krangled PoE Trade.exe' } }
  await selector.poll()
  assert.deepEqual(switches, [])
  focused = gameWindow('poe2')
  await selector.poll()
  assert.deepEqual(switches, ['poe2'])
})

test('detects a game launched later and cancels detection when the app quits', async t => {
  const { load } = fixture(t)
  const { automaticGameSelection } = load('src/game-detection.ts')
  let focused
  const switches = []
  const selector = automaticGameSelection('poe2', {
    activeWindow: async () => focused,
    openWindows: async () => []
  }, () => titles, game => switches.push(game))
  await selector.poll()
  focused = gameWindow('poe1')
  await selector.poll()
  assert.deepEqual(switches, ['poe1'])

  let resolveWindow
  const pending = automaticGameSelection('poe1', {
    activeWindow: () => new Promise(resolve => { resolveWindow = resolve }),
    openWindows: async () => []
  }, () => titles, game => switches.push(game))
  const poll = pending.poll()
  pending.stop()
  resolveWindow(gameWindow('poe2'))
  await poll
  assert.deepEqual(switches, ['poe1'])
})

test('recognizes Wine process names and macOS bundles without an executable path', t => {
  const { load } = fixture(t);
  const { identifyGame } = load('src/game-detection.ts');
  const titles = { poe1: 'Path of Exile', poe2: 'Path of Exile 2' };
  assert.equal(identifyGame({title: 'Path of Exile 2', owner: { name: 'PathOfExileSteam.exe' }}, titles), 'poe2');
  assert.equal(identifyGame({title: 'Path of Exile', owner: { name: 'PathOfExile_x64.exe', path: '/usr/bin/wine-preloader' }}, titles), 'poe1');
  assert.equal(identifyGame({title: '', owner: { name: 'PathOfExile.app' }}, titles), 'poe1');
  assert.equal(identifyGame({title: '', owner: { name: 'PathOfExile2.app' }}, titles), 'poe2');
});
