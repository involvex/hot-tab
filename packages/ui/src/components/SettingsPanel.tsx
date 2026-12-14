import type { ChangeEvent } from "react";
import { isChromeExtension, platformLabel } from "../lib/platform";
import {
  MULTI_INSTANCE_WIDGET_TYPES,
  SEARCH_PROVIDERS,
  THEME_PRESETS,
  addWidgetInstance,
  applyThemePreset,
  canAddWidget,
  isExtensionOnlyWidget,
  labelForWidgetInstance,
  labelForWidgetType,
  removeWidgetInstance,
  type BackgroundType,
  type HotTabSettings,
  type ThemeMode,
  type ThemePreset,
  type WidgetConfig,
  type WidgetSize,
  type WidgetType,
} from "../lib/settings";
import { supportsSplitView } from "../lib/split";
import { downloadSettingsFile, importSettings } from "../lib/storage";

type Props = {
  open: boolean;
  settings: HotTabSettings;
  syncError?: string;
  onClose: () => void;
  onChange: (settings: HotTabSettings) => void;
};

export function SettingsPanel({ open, settings, syncError, onClose, onChange }: Props) {
  if (!open) return null;

  const providers = SEARCH_PROVIDERS.filter(
    (provider) => !(provider.extensionOnly && !isChromeExtension()),
  );
  const splitAvailable = supportsSplitView();
  const addableTypes = (
    [
      ...MULTI_INSTANCE_WIDGET_TYPES,
      "search",
      "clock",
      "bookmarks",
      "topSites",
      "googleKeep",
    ] as WidgetType[]
  ).filter((type) => isChromeExtension() || !isExtensionOnlyWidget(type));

  function updateTheme<K extends keyof HotTabSettings["theme"]>(
    key: K,
    value: HotTabSettings["theme"][K],
  ) {
    const nextTheme = { ...settings.theme, [key]: value };
    if (key !== "preset" && key !== "fontScale" && key !== "mode") {
      nextTheme.preset = "default";
    }
    if (key === "mode" && settings.theme.preset !== "default") {
      nextTheme.preset = "default";
    }
    onChange({
      ...settings,
      theme: nextTheme,
    });
  }

  function onPresetChange(preset: ThemePreset) {
    onChange(applyThemePreset(settings, preset));
  }

  function updateWidget(id: string, patch: Partial<WidgetConfig>) {
    onChange({
      ...settings,
      widgets: settings.widgets.map((widget) =>
        widget.id === id ? { ...widget, ...patch } : widget,
      ),
    });
  }

  function moveWidget(id: string, direction: -1 | 1) {
    const ordered = [...settings.widgets].sort((a, b) => a.order - b.order);
    const index = ordered.findIndex((widget) => widget.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;

    const swap = ordered[target]!;
    ordered[target] = ordered[index]!;
    ordered[index] = swap;

    onChange({
      ...settings,
      widgets: ordered.map((widget, order) => ({ ...widget, order })),
    });
  }

  function onImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const next = importSettings(String(reader.result ?? ""));
        onChange(next);
      } catch {
        window.alert("Could not import settings JSON.");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  return (
    <div className="settings-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="settings-panel"
        role="dialog"
        aria-label="Hot Tab settings"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="settings-header">
          <div>
            <h2>Settings</h2>
            <p className="muted">Running as {platformLabel()}</p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </header>

        <section className="settings-section">
          <h3>Theme</h3>
          <label className="field">
            <span>Preset</span>
            <select
              value={settings.theme.preset}
              onChange={(event) => onPresetChange(event.target.value as ThemePreset)}
            >
              <option value="default">Default</option>
              <option value="hacker">{THEME_PRESETS.hacker.label}</option>
              <option value="paper">{THEME_PRESETS.paper.label}</option>
              <option value="midnight">{THEME_PRESETS.midnight.label}</option>
            </select>
          </label>
          <label className="field">
            <span>Mode</span>
            <select
              value={settings.theme.mode}
              onChange={(event) => updateTheme("mode", event.target.value as ThemeMode)}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label className="field">
            <span>Accent</span>
            <input
              type="color"
              value={settings.theme.accent}
              onChange={(event) => updateTheme("accent", event.target.value)}
            />
          </label>
          <label className="field">
            <span>Background type</span>
            <select
              value={settings.theme.backgroundType}
              onChange={(event) =>
                updateTheme("backgroundType", event.target.value as BackgroundType)
              }
            >
              <option value="gradient">Gradient / CSS</option>
              <option value="solid">Solid color</option>
              <option value="image">Image URL</option>
            </select>
          </label>
          <label className="field">
            <span>Background value</span>
            <input
              type="text"
              value={settings.theme.backgroundValue}
              onChange={(event) => updateTheme("backgroundValue", event.target.value)}
              placeholder={
                settings.theme.backgroundType === "image" ? "https://…" : "CSS color or gradient"
              }
            />
          </label>
          <label className="field">
            <span>Font scale ({settings.theme.fontScale.toFixed(2)})</span>
            <input
              type="range"
              min={0.85}
              max={1.35}
              step={0.05}
              value={settings.theme.fontScale}
              onChange={(event) => updateTheme("fontScale", Number(event.target.value))}
            />
          </label>
        </section>

        <section className="settings-section">
          <h3>Search</h3>
          <label className="field">
            <span>Provider</span>
            <select
              value={settings.search.providerId}
              onChange={(event) =>
                onChange({
                  ...settings,
                  search: {
                    ...settings.search,
                    providerId: event.target.value as HotTabSettings["search"]["providerId"],
                  },
                })
              }
            >
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}
                </option>
              ))}
            </select>
          </label>
          {settings.search.providerId === "custom" ? (
            <label className="field">
              <span>Custom template (`{"{query}"}`)</span>
              <input
                type="text"
                value={settings.search.customTemplate}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    search: {
                      ...settings.search,
                      customTemplate: event.target.value,
                    },
                  })
                }
              />
            </label>
          ) : null}
          {isChromeExtension() ? (
            <p className="hint">
              Browser default uses Chrome Search so your browser search setting stays in control.
              Other providers are optional second choices.
            </p>
          ) : (
            <p className="hint">PWA mode opens the selected provider template in this tab.</p>
          )}
        </section>

        {isChromeExtension() ? (
          <section className="settings-section">
            <h3>Screenshot</h3>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={settings.screenshot.copyToClipboard}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    screenshot: {
                      ...settings.screenshot,
                      copyToClipboard: event.target.checked,
                    },
                  })
                }
              />
              <span>Copy full-page screenshots to the clipboard</span>
            </label>
            <p className="hint">
              When enabled, captures skip the save dialog and copy a PNG instead. Right-click the
              toolbar icon for one-shot clipboard capture.
            </p>
            <p className="hint">
              Suggested shortcut: Alt+Shift+S. Rebind it under{" "}
              <code>chrome://extensions/shortcuts</code>.
            </p>
          </section>
        ) : null}

        {isChromeExtension() ? (
          <section className="settings-section">
            <h3>Split view</h3>
            {splitAvailable ? (
              <p className="hint">
                Search and speed dial can open beside the current tab. Right-click the toolbar icon
                for “Split with new Hot Tab”.
              </p>
            ) : (
              <p className="hint">
                Native split view needs Chrome 155+ (or a matching Edge build). Upgrade the browser
                to enable split actions.
              </p>
            )}
          </section>
        ) : null}

        <section className="settings-section">
          <h3>Widgets</h3>
          <ul className="widget-list">
            {[...settings.widgets]
              .filter((widget) => isChromeExtension() || !isExtensionOnlyWidget(widget.type))
              .sort((a, b) => a.order - b.order)
              .map((widget) => (
                <li key={widget.id} className="widget-list-item">
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={widget.visible}
                      onChange={(event) =>
                        updateWidget(widget.id, {
                          visible: event.target.checked,
                        })
                      }
                    />
                    <span>{labelForWidgetInstance(settings.widgets, widget)}</span>
                  </label>
                  <select
                    value={widget.size}
                    aria-label={`${widget.type} size`}
                    onChange={(event) =>
                      updateWidget(widget.id, {
                        size: event.target.value as WidgetSize,
                      })
                    }
                  >
                    <option value="s">S</option>
                    <option value="m">M</option>
                    <option value="l">L</option>
                  </select>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => moveWidget(widget.id, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => moveWidget(widget.id, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      aria-label={`Remove ${labelForWidgetInstance(settings.widgets, widget)}`}
                      onClick={() => onChange(removeWidgetInstance(settings, widget.id))}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
          </ul>
          <div className="row-actions widget-add-row">
            {addableTypes.map((type) =>
              canAddWidget(settings, type) ? (
                <button
                  key={type}
                  type="button"
                  className="btn"
                  onClick={() => onChange(addWidgetInstance(settings, type))}
                >
                  Add {labelForWidgetType(type)}
                </button>
              ) : null,
            )}
          </div>
          <p className="hint">
            Add more Notes or Speed dial boards (up to 4 each). Search, clock, bookmarks, top sites,
            and Google Keep stay single-instance.
          </p>
        </section>

        <section className="settings-section">
          <h3>Backup</h3>
          {isChromeExtension() ? (
            <p className="hint">
              Chrome Sync shares layout, search, and theme tokens across signed-in devices. Notes,
              speed dial content, screenshot prefs, and data: backgrounds stay on this device.
            </p>
          ) : null}
          {syncError ? <p className="hint settings-sync-error">{syncError}</p> : null}
          <div className="row-actions">
            <button type="button" className="btn" onClick={() => downloadSettingsFile(settings)}>
              Export JSON
            </button>
            <label className="btn file-btn">
              Import JSON
              <input type="file" accept="application/json,.json" hidden onChange={onImportFile} />
            </label>
          </div>
        </section>
      </aside>
    </div>
  );
}
