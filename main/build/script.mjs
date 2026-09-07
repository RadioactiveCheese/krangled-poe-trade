import child_process from 'child_process'
import electron from 'electron'
import esbuild from 'esbuild'
import path from 'node:path'

const isDev = !process.argv.includes('--prod')

const electronRunner = (() => {
  let handle = null
  return {
    restart () {
      console.info('Restarting Electron process.')

      if (handle) handle.kill()
      handle = child_process.spawn(electron, ['.'], {
        stdio: 'inherit'
      })
    }
  }
})()

const visionBuild = await esbuild.build({
  entryPoints: ['src/vision/link-worker.ts'],
  bundle: true,
  platform: 'node',
  outfile: 'dist/vision.js'
})

await esbuild.build({
  entryPoints: ['src/launcher.ts'],
  bundle: true,
  platform: 'node',
  external: ['electron'],
  outfile: 'dist/main.js'
})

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
  }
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
  plugins: (isDev) ? [{
    name: 'electron-runner',
    setup (build) {
      build.onEnd((result) => {
        if (!result.errors.length) electronRunner.restart()
      })
    }
  }] : []
})

if (isDev) {
  await poe2Context.watch()
  await mainContext.watch()
} else {
  await mainContext.rebuild()
  await Promise.all([mainContext.dispose(), poe2Context.dispose()])
}
