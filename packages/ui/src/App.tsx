import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BookmarksWidget } from "./components/BookmarksWidget";
import { ClockWidget } from "./components/ClockWidget";
import { GoogleKeepWidget } from "./components/GoogleKeepWidget";
import { NotesWidget } from "./components/NotesWidget";
import { SearchWidget } from "./components/SearchWidget";
import { SettingsPanel } from "./components/SettingsPanel";
import { SpeedDialWidget } from "./components/SpeedDialWidget";
import { TopSitesWidget } from "./components/TopSitesWidget";
import { isChromeExtension, platformLabel } from "./lib/platform";
import {
  DEFAULT_SETTINGS,
  isExtensionOnlyWidget,
  resolveBackground,
  type HotTabSettings,
  type SearchProviderId,
} from "./lib/settings";
import {
  applySyncSubset,
  getLastSyncWriteError,
  loadSettings,
  saveSettings,
  subscribeSyncSettings,
  subscribeSyncWriteResult,
} from "./lib/storage";

export default function App() {
  const [settings, setSettings] = useState<HotTabSettings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const [syncError, setSyncError] = useState<string | undefined>();
  const [settingsOpen, setSettingsOpen] = useState(() => window.location.hash === "#settings");
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  useEffect(() => {
    void loadSettings().then((loaded) => {
      setSettings(loaded);
      setSyncError(getLastSyncWriteError());
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    void saveSettings(settings);
  }, [ready, settings]);

  useEffect(() => {
    return subscribeSyncWriteResult((error) => {
      setSyncError(error);
    });
  }, []);

  useEffect(() => {
    return subscribeSyncSettings((subset) => {
      setSettings((current) => applySyncSubset(current, subset));
    });
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#settings") {
        setSettingsOpen(true);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const dark = settings.theme.mode === "dark" || (settings.theme.mode === "system" && systemDark);

  const shellStyle = useMemo(
    () =>
      ({
        "--accent": settings.theme.accent,
        "--font-scale": String(settings.theme.fontScale),
        background: resolveBackground(settings),
      }) as CSSProperties,
    [settings],
  );

  const visibleWidgets = [...settings.widgets]
    .filter((widget) => widget.visible)
    .filter((widget) => isChromeExtension() || !isExtensionOnlyWidget(widget.type))
    .sort((a, b) => a.order - b.order);

  const presetClass = settings.theme.preset !== "default" ? `preset-${settings.theme.preset}` : "";

  function patchSettings(next: HotTabSettings) {
    setSettings(next);
  }

  function onProviderChange(providerId: SearchProviderId) {
    setSettings((current) => ({
      ...current,
      search: { ...current.search, providerId },
    }));
  }

  function openSettings() {
    setSettingsOpen(true);
    if (window.location.hash !== "#settings") {
      history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#settings`,
      );
    }
  }

  function closeSettings() {
    setSettingsOpen(false);
    if (window.location.hash === "#settings") {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  return (
    <div
      className={`shell ${dark ? "theme-dark" : "theme-light"} ${presetClass}`.trim()}
      style={shellStyle}
    >
      <header className="topbar">
        <div>
          <p className="eyebrow">Hot Tab</p>
          <h1>Relax in your browser</h1>
        </div>
        <div className="topbar-actions">
          <span className="pill">{platformLabel()}</span>
          <button type="button" className="btn" onClick={openSettings}>
            Customize
          </button>
        </div>
      </header>

      <main className="widget-grid">
        {visibleWidgets.map((widget) => (
          <div
            key={widget.id}
            className={`widget-slot size-${widget.size}`}
            data-type={widget.type}
          >
            {widget.type === "search" ? (
              <SearchWidget settings={settings} onProviderChange={onProviderChange} />
            ) : null}
            {widget.type === "clock" ? <ClockWidget /> : null}
            {widget.type === "speedDial" ? (
              <SpeedDialWidget
                links={settings.speedDialById[widget.id] ?? []}
                onChange={(links) =>
                  setSettings((current) => ({
                    ...current,
                    speedDialById: { ...current.speedDialById, [widget.id]: links },
                  }))
                }
              />
            ) : null}
            {widget.type === "notes" ? (
              <NotesWidget
                value={settings.notesById[widget.id] ?? ""}
                onChange={(notes) =>
                  setSettings((current) => ({
                    ...current,
                    notesById: { ...current.notesById, [widget.id]: notes },
                  }))
                }
              />
            ) : null}
            {widget.type === "bookmarks" ? <BookmarksWidget /> : null}
            {widget.type === "topSites" ? <TopSitesWidget /> : null}
            {widget.type === "googleKeep" ? <GoogleKeepWidget /> : null}
          </div>
        ))}
      </main>

      <footer className="footer">
        <p>Custom new tab, hotkeys & full-page screenshots — all local, no account.</p>
      </footer>

      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        syncError={syncError}
        onClose={closeSettings}
        onChange={patchSettings}
      />
    </div>
  );
}
