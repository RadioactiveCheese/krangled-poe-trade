import child_process from 'child_process'
import electron from 'electron'
import esbuild from 'esbuild'
import path from 'node:path'
import { electronDevArgs } from './electron-dev-args.mjs'

const isDev = !process.argv.includes('--prod')

const electronRunner = (() => {
  let handle = null
  return {
    restart () {
      console.info('Restarting Electron process.')

      if (handle) handle.kill()
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      handle = child_process.spawn(electron, [...electronDevArgs(), ...process.argv.slice(2)], {
        stdio: 'inherit', env
      })
    }
  }
})()

// The launcher and both games' hosts share one Electron process, so each restarts it.
let restartOnBuild = false
let restartTimer
const devPlugins = (isDev) ? [{
  name: 'electron-runner',
  setup (build) {
    build.onEnd((result) => {
      if (!restartOnBuild || result.errors.length) return
      // a change in shared code rebuilds several
      clearTimeout(restartTimer)
      restartTimer = setTimeout(() => electronRunner.restart(), 200)
    })
  }
}] : []

const visionBuild = await esbuild.build({
  entryPoints: ['src/vision/link-worker.ts'],
  bundle: true,
  platform: 'node',
  outfile: 'dist/vision.js'
})

const launcherContext = await esbuild.context({
  entryPoints: ['src/launcher.ts'],
  bundle: true,
  platform: 'node',
  external: ['electron', 'get-windows'],
  define: { 'process.env.KRANGLED_DEV_BUILD': isDev ? '"true"' : 'null' },
  outfile: 'dist/main.js',
  plugins: devPlugins
})
await launcherContext.rebuild()

await esbuild.build({
  entryPoints: ['../poe2/main/src/vision/link-worker.ts'],
  tsconfig: 'tsconfig.json',
  nodePaths: [path.resolve('node_modules')],
  bundle: true,
  platform: 'node',
  outfile: 'dist/poe2/vision.js'
})

const poe2Context = await esbuild.context({
  entryPoints: ['../poe2/main/src/main.ts'],
  tsconfig: 'tsconfig.json',
  nodePaths: [path.resolve('node_modules')],
  bundle: true,
  minify: !isDev,
  platform: 'node',
  external: ['electron', 'uiohook-napi', 'electron-overlay-window'],
  outfile: 'dist/poe2/main.js',
  define: {
    'process.env.STATIC': isDev ? '"../../build/icons"' : '".."',
    'process.env.VITE_DEV_SERVER_URL': isDev ? '"http://localhost:5174"' : 'null'
  },
  plugins: devPlugins
})
await poe2Context.rebuild()

const mainContext = await esbuild.context({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: !isDev,
  platform: 'node',
  external: ['electron', 'uiohook-napi', 'electron-overlay-window'],
  outfile: 'dist/poe1.js',
  define: {
    'process.env.STATIC': (isDev) ? '"../build/icons"' : '"."',
    'process.env.VITE_DEV_SERVER_URL': (isDev) ? '"http://localhost:5173"' : 'null'
  },
  plugins: devPlugins
})

if (isDev) {
  await mainContext.rebuild()
  restartOnBuild = true
  await launcherContext.watch()
  await poe2Context.watch()
  await mainContext.watch()
} else {
  await mainContext.rebuild()
  await Promise.all([launcherContext.dispose(), mainContext.dispose(), poe2Context.dispose()])
}
