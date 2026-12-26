# Changelog

All notable changes to Hot Tab are documented in this file.

## [Unreleased]

## [0.6.0] - 2026-12-26

### Added

- Extension-only Google Keep panel that opens Keep in a tab (or Chrome split when available). Enable it in Customize; it stays hidden by default. Keep cannot be embedded or synced via API on personal Gmail.

## [0.5.1] - 2026-12-09

### Fixed

- Chrome Sync quota is measured in UTF-8 bytes so non-ASCII settings cannot slip past the 8 KB limit.
- A failed Chrome Sync read keeps local settings and shows the Settings hint.

## [0.5.0] - 2026-12-09

### Added

- Chrome profile sync via `chrome.storage.sync` for layout, search provider, and theme tokens.
- Settings Backup hint explaining what syncs vs what stays on-device; soft error if a sync write fails.

### Changed

- Extension still mirrors the full settings blob in `chrome.storage.local`; notes, speed dial content, screenshot prefs, and `data:` backgrounds remain local-only.
- Sync writes are debounced to respect Chrome sync write quotas. Payload size is measured in UTF-8 bytes, and a failed sync read keeps local settings with a Settings hint.

## [0.4.0] - 2026-12-09

### Added

- Custom dashboard: add and remove widget instances from Settings.
- Multiple Notes and Speed dial boards (up to 4 each) with independent per-instance data.
- Settings schema `version: 2` with `notesById` / `speedDialById` maps.

### Changed

- Importing older v1 settings migrates global `notes` / `speedDial` onto the first matching widget instances.
- Duplicate single-instance widgets (search, clock, bookmarks, top sites) are collapsed to one on normalize.

## [0.3.1] - 2026-12-09

### Fixed

- Screenshot settings are extension-only (hidden on PWA), matching Split view.
- Invalid or extension-only `browser` search providers are sanitized in `normalizeSettings` (PWA maps `browser` → DuckDuckGo), so load/import no longer relies on an App-side remap.
- Customize now sets `#settings`, matching the toolbar deep link.

### Removed

- Unused Expo `bridge.ts` scaffold.

## [0.3.0] - 2026-12-09

### Added

- Bookmarks widget (bookmark bar links) behind optional `bookmarks` permission.
- Top sites widget behind optional `topSites` permission.
- Grant-access CTA per widget; Split actions when `chrome.tabs.createSplit` is available.
- Older settings imports append the new widgets without wiping layout.

## [0.2.2] - 2026-12-08

### Fixed

- Split search with the browser-default provider now opens Chrome Search in a new tab and pairs it with `createSplit`, instead of silently navigating to DuckDuckGo.

## [0.2.1] - 2026-12-07

### Changed

- Synced source `apps/browser/manifest.json` version with package / magic-pwa config (was stuck on 0.1.0).

### Added

- Root `CHANGELOG.md` and a tag-triggered GitHub Actions release that attaches a `dist/chrome` zip.
- Unit tests for split-view feature detection and the split search path.

## [0.2.0] - 2026-12-05

### Added

- Toolbar context menu: screenshot, copy to clipboard, split with new Hot Tab (Chrome 155+), open settings.
- Optional setting to copy screenshots to the clipboard instead of opening a save dialog.
- Split view actions for search and speed dial when `chrome.tabs.createSplit` is available.
- Theme presets: Default, Hacker, Paper, Midnight.

### Fixed

- Full-page screenshot throttle (~500ms) and clearer feedback when capture is blocked or hits the slice cap.

## [0.1.0] - 2026-12-05

### Added

- Shared React new tab UI as Chrome / Edge MV3 extension and PWA.
- Widgets: search, clock, speed dial, notes (show/hide, reorder, size S/M/L).
- Theme: light / dark / system, accent, gradient / solid / image URL, font scale.
- Search: browser default via `chrome.search`, plus DuckDuckGo, Brave, Ecosia, and custom `{query}` templates.
- Settings export / import (JSON).
- Full-page screenshot via hotkey and toolbar (stitched viewport captures).
