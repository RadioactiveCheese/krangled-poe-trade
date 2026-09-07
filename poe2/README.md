# PoE 2 integration

The PoE 2 runtime is imported from [Kvan7/Exiled-Exchange-2](https://github.com/Kvan7/Exiled-Exchange-2), master commit `cca30662bf31eaf38bd711e2ec1a6b899a06c40e` (v0.16.3), inspected on 2026-09-07. Its MIT license is retained here and included in packaged applications.

Krangled ships one installer and updater. Select **Game → Path of Exile / Path of Exile 2** from the tray menu; changing games restarts the application. Existing installations default to PoE 1. The selected game is remembered in `game.json` inside Krangled's user-data directory.

PoE 1 retains `apt-data/config.json`. PoE 2 uses `apt-data/poe2/config.json`, separate uploads and library files, and a separate Electron session cache. Each runtime owns its parser, item/stat metadata, trade endpoints, leagues, renderer and IPC types. This preserves existing Krangled PoE 1 behavior while importing the complete EE2 PoE 2 implementation. Krangled-specific PoE 1 UI enhancements are not automatically ported to the PoE 2 renderer.

## Development and validation

From the repository root:

```sh
npm ci --prefix main
npm ci --prefix renderer
npm ci --prefix poe2/renderer
npm test --prefix main
npm test --prefix renderer
npm test --prefix poe2/renderer
npm run build --prefix renderer
npm run build --prefix poe2/renderer
npm run build --prefix main
```

Tests generate data indexes. If building without running tests first, run `npm run make-index-files` in both renderer directories. For development, run `npm run dev` in `renderer` (port 5173), `poe2/renderer` (port 5174), and `main`. Only the selected game's renderer connects to the native host. Close the other game's browser tab before switching while using the development server.

`main/build/script.mjs` builds a launcher and both native hosts with Krangled's shared dependency versions. Packaging includes both renderers, hosts and the upstream license. PoE 2 host type resolution refers to `main/node_modules`; it does not require another native dependency installation.

## Local changes to the imported source

- Krangled branding, issue/release links, shared update destination and tray game selector.
- Separate PoE 2 config, upload, OCR and library paths.
- Native host uses Krangled's dependencies; the optional upstream development extension installer is omitted.
- PoE 2 live metadata refresh accepts additions, removals and renames even when entry counts do not grow. HTTP errors and empty responses preserve the last good snapshot; superseded requests cannot overwrite it.
- Eleven legacy PoE 1 category mappings absent from the authoritative PoE 2 API are removed.
- Imported campaign-log tests handle CRLF fixtures and assert timestamps in local time.

The original upstream renderer tests remain included. Future imports should compare this pinned commit with the desired EE2 revision and reconcile the changes above; do not replace the root PoE 1 renderer with the PoE 2 tree.

## Authoritative metadata audit

The complete `/api/trade2/data/{filters,items,stats,static}` responses were fetched from `www.pathofexile.com` on 2026-09-07 and saved under `renderer/specs/data`. `metadata-audit.json` compares every official category, item name, stat ID and bulk tag with the bundled English mappings, including missing and obsolete entries.

The snapshot has 63 categories, 3,900 distinct item names, 8,216 stat IDs and 772 bulk tags. Localized parsing data is intentionally supplemented by EE2's runtime TradeData fallback; missing local stat IDs do not mean those IDs are absent from the runtime metadata. The tests verify every official item and stat enters that fallback and cover same-count renames and one-sided additions. Category coverage records broad and exact-name/bulk families explicitly so additions and renames are reviewable.

To refresh and review the audit:

```sh
node poe2/renderer/scripts/audit-metadata.mjs --refresh
npm test --prefix poe2/renderer
```

Review the resulting snapshot and audit diff before accepting changes. Normal tests use checked-in fixtures and never depend on network availability.
