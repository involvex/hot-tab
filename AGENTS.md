# AGENTS.md

## Commands

- `bun install` — install workspace deps
- `bun run doctor` — magic-pwa tooling check
- `bun run dev` / `bun run dev:web` — Vite PWA on `:5173` (LAN host)
- `bun run build` — all enabled targets (web + chrome)
- `bun run build:web` — `dist/web`
- `bun run build:chrome` — `dist/chrome` (load unpacked)
- `bun run lint` / `bun run fmt` / `bun run check` — Bun tooling scripts when present
- `bun run test` — unit tests under `packages/ui`

Never auto-run `adb install` / device launch commands for the user.

## Layout

```text
apps/web          # PWA Vite config (vite-plugin-pwa only here)
apps/browser      # MV3 manifest, background SW, offscreen stitch, icons
packages/ui       # Shared React NTP UI, settings, storage, search
magic-pwa.config.ts
dist/web
dist/chrome
```

## Conventions

- English UI copy; slogan: “Relax in your browser – custom new tab, hotkeys & full-page screenshots.”
- Prefer Bun for CLI scripts; Node is fine when Vite/Electron tooling requires it
- Keep `vite-plugin-pwa` off the Chrome/extension Vite config
- Extension permissions live in `magic-pwa.config.ts` → `chrome.permissions` (builder overwrites manifest permissions on build)
- New tab override: `chrome_url_overrides.newtab` → `index.html`
- Search: use `chrome.search.query` for browser default; do not set `chrome_settings_overrides`
- Settings: full blob in `chrome.storage.local` / `localStorage`; extension also syncs layout/search/theme tokens via `chrome.storage.sync` (notes, speed dial, screenshot, `data:` backgrounds stay local); no app accounts
- Screenshot: `activeTab` + `scripting` + offscreen stitch; no `debugger`, no permanent `<all_urls>`

## Gotchas

- magic-pwa `create` scaffolds a monorepo (`apps/*`, `packages/ui`), not the older `src/renderer` layout
- Chrome builder overwrites `name`, `version`, `permissions`, `host_permissions` from config
- Keep `bookmarks` / `topSites` on source `optional_permissions` only — never in required `chrome.permissions`
- Suggested hotkey `Alt+Shift+S` may be rejected or remapped by Chrome — users rebind under `chrome://extensions/shortcuts`
- `captureVisibleTab` is capped at `MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND` (2); the stitch loop must throttle (~500ms) and retry once on quota errors
- Without the `tabs` permission, `tab.url` can be missing; treat that as “switch to a normal web page”, do not add `tabs` just to read URLs
- Split view needs Chrome 155+ (`chrome.tabs.createSplit` / `splitWithTabId`); feature-detect and hide UI when absent
- Titanium NTP overrides need a build after the Aug 2026 restore; Kiwi is discontinued
- Do not add adblock-rust / DNR blocker into this listing (single-purpose + rule limits)
- Google Keep API is Workspace Enterprise + domain-wide delegation only; personal Gmail cannot sync notes. Keep also sends `X-Frame-Options: SAMEORIGIN`, so do not iframe it — use the `googleKeep` launcher widget instead

## Current work

Hot Tab Unreleased: Google Keep launcher panel (open tab/split; no embed/API). See `CHANGELOG.md`.

## Learned preferences

- User runs ADB / device installs themselves — print commands only
- Prefer magic-pwa for multi-target web/chrome shells
- Prefer finishing in-flight `/release-batch` work before starting new feature themes
- Product briefs may be German; ship English UI copy only

## Learned workspace facts

- Repo slug/name: Hot Tab (`com.involvex.hottab`)
- GitHub: `involvex/hot-tab`
- Targets enabled: web + chrome only (no electron, no android/Expo)
- Shared UI package: `@hot-tab/ui`
- Toolbar action has no popup: left-click screenshots; `contextMenus` for clipboard / split / settings
- Theme presets: `default`, `hacker`, `paper`, `midnight`
- Extension-only widgets: `bookmarks`, `topSites` (optional permissions + Grant access CTA); `googleKeep` (no extra permission — opens keep.google.com)
- Multi-instance widgets: `notes`, `speedDial` (cap 4); settings schema version 2 uses `notesById` / `speedDialById`
- Sync key `hot-tab.settings.sync`; local key `hot-tab.settings`; sync subset omits notes/speedDial/screenshot and strips `data:` backgrounds
