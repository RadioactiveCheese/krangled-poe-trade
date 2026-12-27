# PoE 2 integration

The PoE 2 runtime is imported from [Kvan7/Exiled-Exchange-2](https://github.com/Kvan7/Exiled-Exchange-2), [v1.0.104](https://github.com/Kvan7/Exiled-Exchange-2/releases/tag/v1.0.104) at `a025aebe`, integrated on 2026-12-26. Four later fixes come from its `dev` branch (`b4fbacd1`, `83b76fbf`, `ae47e3bf`, `dc19510b`), and two from open pull requests ([#1080](https://github.com/Kvan7/Exiled-Exchange-2/pull/1080), [#1148](https://github.com/Kvan7/Exiled-Exchange-2/pull/1148)). Its MIT license is retained here and included in packaged applications.

Krangled ships one installer and updater. It detects the running game at startup and follows the focused game automatically. Each game retains its own keybinds and settings. Switching game focus restarts the overlay with the matching profile; focusing the overlay or another application keeps the current profile. With neither game running, `game.json` supplies the last detected game as a startup hint (PoE 1 on a fresh installation).

PoE 1 retains `apt-data/config.json`. PoE 2 uses `apt-data/poe2/config.json`, separate uploads and library files, and a separate Electron session cache. Each runtime owns its parser, item/stat metadata, trade endpoints, leagues, renderer and IPC types. This preserves existing Krangled PoE 1 behavior while importing the complete EE2 PoE 2 implementation. Krangled’s existing themes and enhanced tooltip display are shared directly with the PoE 2 renderer.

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

PoE 2 generates its indexes automatically during Vite builds and tests for all ten locales. If building PoE 1 without running tests first, run `npm run make-index-files --prefix renderer`. For development, run `npm run dev` in `renderer` (port 5173), `poe2/renderer` (port 5174), and `main`. Only the selected game's renderer connects to the native host. Close the other game's browser tab before switching while using the development server.

`main/build/script.mjs` builds a launcher and both native hosts with Krangled's shared dependency versions. Packaging includes both renderers, hosts and the upstream license. PoE 2 host type resolution refers to `main/node_modules`; it does not require another native dependency installation.

## Local changes to the imported source

- Krangled branding, issue/release links, shared update destination and automatic game detection.
- Separate PoE 2 config, upload, OCR and library paths.
- Native host uses Krangled's dependencies; the optional upstream development extension installer is omitted.
- PoE 2 live metadata refresh accepts additions, removals and renames even when entry counts do not grow. HTTP errors and empty responses preserve the last good snapshot; superseded requests cannot overwrite it.
- The parser matches a unique against its copied base, including legacy variants. If a variant is missing locally, it checks the exact pair in TradeData. A missing translation uses the English base in the query. New trap bases come from the official weapon group, keeping similarly named gems separate.
- The English reference names for Byrnabas, The Road Warrior and Splinter of Lorrata match trade across all ten locales. Keep these corrections when refreshing localized data.
- Unique entries cover every named pair in the official item list, with current per-variant art from the PoE CDN. `unique.baseName` holds the localized base when that base has no `ITEM` entry. Upstream v1.0.104 still lacks some of these and ships nameless or placeholder ones; `specs/data/unique-images.test.ts` guards them.
- Eleven legacy PoE 1 category mappings absent from the authoritative PoE 2 API are removed.
- Imported campaign-log tests handle CRLF fixtures and assert timestamps in local time.

The original upstream renderer tests remain included. Future imports should compare this pinned commit with the desired EE2 revision and reconcile the changes above. The next merge can use `git merge -X subtree=poe2`; keep our item reference names when `items.ndjson` conflicts. Do not replace the root PoE 1 renderer with the PoE 2 tree.

Game detection uses the foreground window's process identity and exact window title, including each profile's custom title. The native `get-windows` dependency supports Windows, macOS and X11; the existing Linux overlay requires X11 as well. Detection does not request macOS screen recording or accessibility permission; where titles are unavailable it uses the game process's application path. Window information is used locally for game selection and is not logged or sent to a service.

## Shared Krangled presentation

Krangled's root renderer owns the theme loader, theme settings, global styles,
fonts, tooltip component, affix metadata parsing, makeup view, and summary footer.
PoE 2 imports those components directly. Its adapter retains rune sockets,
granted skills, runic headers, desecrated and mutated modifiers, and localized
PoE 2 text. Shared theme files are served from the same user folder in both games.
The PoE 2 Vite build includes shared presentation assets automatically.

## Authoritative metadata audit

The complete `/api/trade2/data/{filters,items,stats,static}` responses were fetched from `www.pathofexile.com` on 2026-12-26 and saved under `renderer/specs/data`. `metadata-audit.json` compares every official category, item name, stat ID and bulk tag with the bundled English mappings, including missing and obsolete entries.

The snapshot has 67 categories, 4,445 distinct item names, 9,568 stat IDs and 658 distinct static IDs. The audit reads individual stats and grouped stats. It reports literal ID differences, including local parent stats whose official entries have an option suffix. The runtime augments bundled data with the trade API. Broad categories and families handled by exact name or bulk ID appear separately in the audit.

Tests use the saved responses to check the runtime lookup tables and the final search requests. They cover 833 named unique equipment variants (excluding API placeholders), all 22 trap bases, Rune of Liberation's bulk ID, Projected Mirage, same-size renames and recovery after a failed initial load.

To refresh and review the audit:

```sh
node poe2/renderer/scripts/audit-metadata.mjs --refresh
npm test --prefix poe2/renderer
```

Review the resulting snapshot and audit diff before accepting changes. Normal tests use checked-in fixtures and never depend on network availability.
