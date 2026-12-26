# Hot Tab

**Relax in your browser – custom new tab, hotkeys & full-page screenshots.**

Hot Tab is a calm, local-first new tab page you can customize (widgets, theme, search providers) plus a full-page screenshot hotkey. One React UI ships as:

- a **Chrome / Edge MV3 extension** (overrides the new tab page)
- a **PWA** for browsers without extension install

Scaffolded with [`@involvex/magic-pwa`](https://www.npmjs.com/package/@involvex/magic-pwa).

## Platform matrix

| Surface                           | New tab UI                   | Screenshot hotkey / toolbar                | Notes                                                                  |
| --------------------------------- | ---------------------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| Chrome / Edge desktop (extension) | Yes (`chrome_url_overrides`) | Yes (`Alt+Shift+S` suggested + toolbar)    | Load unpacked from `dist/chrome`                                       |
| Titanium Browser (Android)        | Yes on current builds        | Hardware keyboard / toolbar when supported | NTP overrides were broken mid-2026; use a build after the Aug 2026 fix |
| Edge Android (stable)             | Via **PWA**                  | No                                         | Stable Edge Android only allows curated extensions                     |
| Chrome Android                    | Via **PWA**                  | No                                         | Stock Chrome Android has no extensions                                 |
| Kiwi                              | Unsupported                  | —                                          | Browser shut down in 2025                                              |

Ad blocking is **not** part of this extension (Chrome single-purpose + MV3 limits). Use a dedicated blocker if you need one.

## Features

- Widgets: search, clock, speed dial, notes, plus extension-only bookmarks, top sites, and Google Keep (show/hide, reorder, size S/M/L; add/remove instances — multiple notes and speed dial boards)
- Theme presets: Default, Hacker, Paper, Midnight, plus light / dark / system, accent, gradient / solid / image URL, font scale
- Search: browser default via `chrome.search` in the extension; DuckDuckGo, Brave, Ecosia, or a custom `{query}` template
- Settings export / import (JSON) so the PWA and extension can share the same layout
- Chrome Sync (extension): layout, search, and theme tokens follow your signed-in profile; notes, speed dial content, screenshot prefs, and data: backgrounds stay on-device
- Full-page screenshot of the active tab (stitched viewport captures; blocked on `chrome://`, Web Store, and extension pages)
- Toolbar icon menu: screenshot, copy to clipboard, split with new Hot Tab (Chrome 155+), open settings
- Optional setting to copy screenshots to the clipboard instead of opening a save dialog
- Split view actions for search, speed dial, bookmarks, top sites, and Google Keep when the browser exposes `chrome.tabs.createSplit`
- Bookmarks and top sites request optional Chrome permissions only when you click **Grant access**
- Google Keep (extension): opens `keep.google.com` in a tab or Chrome split. Hidden by default — enable it in Customize. Keep cannot be embedded, and personal Gmail cannot sync notes via the Keep API

## Layout

```text
apps/
  web/       # Vite + vite-plugin-pwa
  browser/   # Chrome MV3 extension (background, offscreen, manifest)
packages/
  ui/        # Shared React new-tab UI
```

## Scripts

```bash
bun install
bun run doctor
bun run dev:web          # PWA on :5173
bun run build            # web + chrome
bun run build:web
bun run build:chrome
bun run test             # unit tests under packages/ui
```

## Load the extension

1. `bun run build:chrome`
2. Open `chrome://extensions` (or Edge equivalent)
3. Enable **Developer mode**
4. **Load unpacked** → select `dist/chrome`
5. Open a new tab
6. Optional: rebind the screenshot shortcut at `chrome://extensions/shortcuts`

Toolbar action: click the Hot Tab icon to capture the active page. Right-click the icon for clipboard capture, split view, and settings.

## Install the PWA

1. `bun run build:web` (or `bun run dev:web` while developing)
2. Open the site in a supporting browser
3. Use **Install app** / Add to Home Screen

PWA mode keeps widgets, theme, and search templates. It cannot override the browser new tab page or capture other tabs.

## Config

Edit [`magic-pwa.config.ts`](magic-pwa.config.ts). Chrome permissions are taken from `chrome.permissions` on every chrome build; keep them in sync with the source manifest intent.
