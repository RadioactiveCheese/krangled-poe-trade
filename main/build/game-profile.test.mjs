import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const require = createRequire(import.meta.url)
function fixture (t) {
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
      require: name => name === 'electron' ? {
        app, dialog: { showErrorBox: (...args) => events.push(args) }
      } : name.startsWith(path.join(directory, 'bundle')) ? events.push(name) : require(name)
    })
    return module.exports
  }
  return { directory, events, load }
}

test('existing installations default to PoE 1; game selection persists and restarts once', t => {
  const { directory, events, load } = fixture(t)
  const { selectedGame, gameMenu } = load('src/game-profile.ts')
  assert.equal(selectedGame(), 'poe1')
  const choices = gameMenu('poe1').submenu
  choices[0].click()
  assert.deepEqual(events, [])
  choices[1].click()
  assert.equal(selectedGame(), 'poe2')
  assert.deepEqual(events, ['relaunch', 'quit'])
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

test('PoE 2 configuration saves cannot overwrite an existing PoE 1 profile', async t => {
  const { directory, load } = fixture(t)
  const { ConfigStore: Poe1Store } = load('src/host-files/ConfigStore.ts')
  const { ConfigStore: Poe2Store } = load('../poe2/main/src/host-files/ConfigStore.ts')
  const server = { onEventAnyClient () {} }
  const poe1 = new Poe1Store(server)
  const poe2 = new Poe2Store(server)
  await poe1.save('{"leagueId":"PoE 1 league"}', false)
  assert.equal(await poe2.load(), null)
  await poe2.save('{"leagueId":"PoE 2 league"}', false)
  assert.equal(await poe1.load(), '{"leagueId":"PoE 1 league"}')
  assert.equal(await poe2.load(), '{"leagueId":"PoE 2 league"}')
  assert.ok(fs.existsSync(path.join(directory, 'apt-data/config.json')))
  assert.ok(fs.existsSync(path.join(directory, 'apt-data/poe2/config.json')))
})
