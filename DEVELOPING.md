# How this works

There are 2 main parts of the app:

1. renderer: this is the HTML/Javascript-based UI rendered within the Electron container. This runs Vue.js, a React-like Javascript framework for rendering front-end.
2. main: includes the main app (written in Electron). Handles keyboard shortcuts, brings up the UI and overlays.

Note that these 2 both depend on each other, and one cannot run without the other.

# How to develop

The most up-to-date build instructions can be derived from
[the CI workflow](./.github/workflows/ci.yml).

```sh
cd renderer
npm ci
npm run dev

# In a second shell
cd main
npm ci
npm run dev
```

# How to build

Vite generates the item/stat indexes before development and production builds,
and regenerates them when their NDJSON source files change during development.
Development data loads pin indexes to the source snapshot they read, so edits
between requests cannot mix offsets from different generations. The server keeps
up to sixteen historical dataset snapshots; reload if an old snapshot expires.
`npm run make-index-files` remains available for tools that load data outside Vite.

```sh
cd renderer
npm ci
npm run make-index-files
npm run lint
npm test
npm run build

cd ../poe2/renderer
npm ci
npm run make-index-files
npm run lint
npm test
npm run build

cd ../../main
npm ci
npm test
npm run build
# We want to sign with a distribution certificate to ensure other users can
# install without errors
CSC_NAME="Certificate name in Keychain" npm run package
```

PoE 2 development also needs `npm ci` and `npm run dev` in `poe2/renderer`
(port 5174). Keep the PoE 1 renderer on port 5173. The launcher detects the
running game and follows game focus automatically. See [poe2/README.md](./poe2/README.md) for separate
profile locations, upstream provenance and the metadata refresh workflow.

For an isolated Electron window without a game, run
`npm run dev --prefix main -- --dev-window --dev-profile=poe1` (or `poe2`).
Both renderer dev servers must be running. This uses the `-dev` user-data
folder and forces the requested game only in development. Omit `--dev-profile`
to exercise automatic detection. The Development menu opens a tooltip preview
using the production components and representative item fixtures. Production
builds omit the preview and ignore these development flags.

# Dependency deprecation warnings

`npm ci` in `renderer` is warning-free. `npm ci` in `main` still prints four
`npm warn deprecated` lines. All four come from transitive dev dependencies of
`electron-builder`/`electron-updater` that we cannot reach from here, so they are
expected and can be ignored:

| Package | Reached via | Why it is stuck |
| --- | --- | --- |
| `lodash.isequal@4.5.0` | `electron-updater` | Still a direct dependency of the latest `electron-updater`. |
| `glob@7.2.3`, `inflight@1.0.6` | `@electron/asar@3.4.1` | `app-builder-lib` pins `@electron/asar` to an exact `3.4.1`. `@electron/asar@4` moves to `glob@13` but changes its module shape, which `@electron/universal` still consumes as a CJS default import. |
| `rimraf@2.6.3` | `electron-builder-squirrel-windows` → `electron-winstaller` → `temp@0.9.4` | `temp` has published nothing newer than `0.9.4`. We never build a Squirrel target (see `electron-builder.yml`), but `electron-builder-squirrel-windows` is a non-optional peer of `app-builder-lib`, so npm installs it regardless. |

The warnings that *were* fixable are handled by version bumps and by the
`overrides` blocks in `main/package.json` and `renderer/package.json`. Those
overrides exist purely to pull deprecated transitive packages forward; drop an
entry once the parent package stops needing it:

- `main`: `global-agent@^4` — `@electron/get` asks for `^3`, which drags in the
  deprecated `boolean` and `roarr`. v4 dropped both and keeps the single
  `bootstrap()` call `@electron/get` makes (inside a `try`/`catch`, and only when
  `ELECTRON_GET_USE_PROXY` is set).
- `renderer`: `magic-string@^0.30` — `@vue/compiler-sfc@3.2.37` asks for `^0.25`,
  which depends on the deprecated `sourcemap-codec`. Vue moved to the same
  `^0.30` range in 3.3. Removable once `vue` is upgraded past 3.2.
- `renderer`: `js-beautify@^2` — `@vue/test-utils` asks for `^1.14.9`, whose
  newest release still uses the deprecated `glob@10`. `js-beautify` is only used
  to pretty-print HTML in test output.
- `renderer`: `nopt@^8` / `abbrev@^3` — `js-beautify@2` pulls `nopt@10`, whose
  `engines` field excludes odd-numbered Node releases and produces `EBADENGINE`
  warnings for anyone on Node 23/25. Both are only reachable from the
  `js-beautify` CLI, which nothing here invokes; the programmatic API that
  `@vue/test-utils` uses never touches them. Pinning a major below what
  `js-beautify@2` declares is nonetheless a downgrade, so it was checked by
  hand: `npx js-beautify`, including the `--brace-style` path that exercises
  `js-beautify`'s custom `nopt.typeDefs` and `nopt.clean` calls, works on
  `nopt@8.1.0`. Drop both overrides if the CLI ever starts misbehaving.

# Why `electron-builder` is pinned exactly

`main/package.json` pins `electron-builder` to an exact version rather than a
caret range. `build/app-builder-lib+<version>.patch` is generated against one
specific `app-builder-lib` release, and `patch-package` matches on package name
only — against a *different* version it either fails outright or, worse, applies
with nothing but a warning. This repo previously carried a `26.8.1` patch under
an `^26.9.0` range and sat in that second state.

Bumping `electron-builder` therefore means regenerating the patch as part of the
same change. Note the order below: `patch-package <name>` produces a diff of
whatever is in `node_modules` *right now* against a pristine copy of that
version. On a version bump the old patch usually fails to apply, which leaves
`node_modules/app-builder-lib` pristine — so regenerating first would produce an
empty diff and silently drop the AppRun fix. Re-apply the edit by hand first.

```sh
cd main
# 1. change the version in package.json, then:
npm install   # expect patch-package to fail here; that is the point

# 2. re-apply the edit by hand, in
#    node_modules/app-builder-lib/out/targets/appimage/appImageUtil.js,
#    inside the AppRun heredoc:
#      -args=("$@")
#      -NUMBER_OF_ARGS="$#"
#      +args=("$@" "--ozone-platform=x11")
#      +NUMBER_OF_ARGS="\${#args[@]}"

# 3. regenerate, and only then drop the old patch
npx patch-package app-builder-lib --patch-dir build
grep ozone-platform build/app-builder-lib+<new version>.patch  # must match
git rm build/app-builder-lib+<old version>.patch

# 4. confirm a clean install applies it
rm -rf node_modules && npm ci
grep ozone-platform node_modules/app-builder-lib/out/targets/appimage/appImageUtil.js
```

`build/apprun-patch.test.mjs` re-asserts the patched AppRun script at AppImage
build time, but that only runs during packaging — step 3's `grep` is what keeps
an empty patch from reaching `main` in the first place.

`tailwindcss@3` also reached the deprecated `glob@10` through `sucrase@3.35.0`;
`sucrase@3.35.1` swapped it for `tinyglobby`, so a lockfile refresh was enough.

# CI, releases, and upstream updates

- Pull requests and pushes to `main` run
  [CI](./.github/workflows/ci.yml) without publishing an installer.
- Pushing a tag such as `v3.29.200` runs
  [Release](./.github/workflows/release.yml). The tag must match the version in
  `main/package.json`. Windows, Linux, and macOS packages and updater metadata
  are published to the matching GitHub Release.
- [Sync upstream](./.github/workflows/sync-upstream.yml) runs daily and can
  also be started from the Actions tab. It never merges upstream code: upstream
  changes are ported by hand in focused pull requests. Instead it keeps an
  issue labelled `upstream-sync` listing every upstream commit and open
  upstream pull request that is not yet settled, and closes it when nothing is
  left.

For the sync workflow to open pull requests, enable **Allow GitHub Actions to
create and approve pull requests** under **Settings > Actions > General >
Workflow permissions** in the GitHub repository. The workflows grant write
access only to the release and sync jobs that need it.

The packaged app checks the releases from `RadioactiveCheese/krangled-poe-trade`
because that publisher is configured in `main/electron-builder.yml`.

## Recording upstream decisions

Settle upstream work in either of two ways:

- **Cite it.** A merged pull request whose description names an upstream commit
  SHA (at least seven characters, e.g. `Adapted from upstream 1cd83787`) or an
  upstream pull request (`upstream #1816` or its URL) counts as adopting it.
- **Record it** in [`.github/upstream-ledger.json`](./.github/upstream-ledger.json),
  keyed by upstream commit SHA under `commits` or upstream PR number under
  `pulls`. `adopted` and `rejected` settle an item; `partial` and `deferred` keep
  it in the report. A ledger entry overrides a citation, so mark a commit
  `partial` when a pull request cited it but ported only some of it.

A decision on an upstream pull request carries over to its commits when
upstream squashes or merges it, unless a `commits` entry says otherwise.

When every upstream commit up to some point is settled, the workflow opens a
`chore/upstream-baseline` pull request containing `git merge -s ours` of that
commit. It changes no files; it makes git treat those commits as merged so they
leave the report. **Merge it with "Create a merge commit"**: squash and rebase
merges discard the upstream parent, and the next report will warn if that
happens.
