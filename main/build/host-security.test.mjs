import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

const require = createRequire(import.meta.url)

function load (entry, electron = {}) {
  const { outputFiles } = buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], write: false })
  const module = { exports: {} }
  vm.runInThisContext(`(function (module, exports, require) {${outputFiles[0].text}\n})`)(
    module, module.exports, (id) => (id === 'electron') ? electron : require(id))
  return module.exports
}

test('only pages served by the app may open its event socket', () => {
  const { isSameOrigin } = load('src/same-origin.ts')
  const check = (origin, host, listen = false) => isSameOrigin({ headers: { origin, host } }, listen)
  assert.equal(check('http://localhost:5555', 'localhost:5555'), true)
  assert.equal(check('http://127.0.0.1:5555', '127.0.0.1:5555'), true)
  assert.equal(check('http://[::1]:5555', '[::1]:5555'), true)
  assert.equal(check('https://evil.example', 'localhost:5555'), false)
  assert.equal(check('http://localhost:8080', 'localhost:5555'), false)
  assert.equal(check(undefined, 'localhost:5555'), false)
  assert.equal(check('null', 'localhost:5555'), false)
  // DNS rebinding: the attacker's name points at this computer
  assert.equal(check('http://evil.example:5555', 'evil.example:5555'), false)
  assert.equal(check('http://my-pc:5555', 'my-pc:5555', true), true)
  assert.equal(check('http://evil.example', 'my-pc:5555', true), false)
})

for (const [game, server] of [['PoE 1', 'src/server.ts'], ['PoE 2', '../poe2/main/src/server.ts']]) {
  test(`the ${game} event socket is guarded`, () => {
    assert.match(fs.readFileSync(server, 'utf8'), /req\.url !== ['"]\/events['"] \|\| !isSameOrigin\(req\)/)
  })
}

function writerFixture (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'krangled-writer-test-'))
  t.after(() => {
    assert.ok(path.basename(directory).startsWith('krangled-writer-test-'))
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const { FileWriter } = load('../poe2/main/src/host-files/FileWriter.ts', { app: { getPath: () => directory } })
  const logs = []
  let send
  const writer = new FileWriter({ onEventAnyClient: (_, cb) => { send = cb } }, { write: (line) => logs.push(line) })
  return { directory, writer, logs, send: (e) => send(e), output: path.join(directory, 'new', 'folder') }
}

test('the first client log events are written, in order, to a folder that did not exist', async (t) => {
  const { writer, send, output } = writerFixture(t)
  await writer.restart(true, output)
  for (let ts = 1; ts <= 50; ts++) send({ action: 'client-log-event', data: { ts }, close: ts === 50 })
  await writer.queue
  const lines = fs.readFileSync(path.join(output, 'client-log.ndjson'), 'utf8').trim().split('\n')
  assert.deepEqual(lines.map(line => JSON.parse(line).ts), Array.from({ length: 50 }, (_, i) => i + 1))
})

test('sessions stay inside the output folder', async (t) => {
  const { directory, writer, send, output, logs } = writerFixture(t)
  await writer.restart(true, output)
  for (const name of ['../escaped', '..\\escaped', 'C:escaped']) send({ action: 'session', start: true, name, header: 'h' })
  send({ action: 'session', start: true, name: 'ok', header: 'h' })
  send({ action: 'log-item', text: 'row' })
  send({ action: 'session', start: false })
  await writer.queue
  assert.equal(logs.filter(line => line.includes('Invalid session')).length, 3)
  assert.deepEqual(fs.readdirSync(output), ['ok.csv'])
  assert.deepEqual(fs.readdirSync(directory), ['new'])
  assert.equal(fs.readFileSync(path.join(output, 'ok.csv'), 'utf8'), 'h\nrow\n')
})
