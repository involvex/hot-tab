import { isChromeExtension } from "./platform";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type HotTabSettings,
  type WidgetConfig,
} from "./settings";

export const STORAGE_KEY = "hot-tab.settings";
export const SYNC_STORAGE_KEY = "hot-tab.settings.sync";

/** Chrome sync per-item quota is 8 KB; keep background URLs well under that. */
export const MAX_SYNC_BACKGROUND_CHARS = 2048;
const SYNC_WRITE_DEBOUNCE_MS = 400;
/** Stay under Chrome's 8,192-byte per-item quota (UTF-8, not UTF-16 code units). */
const MAX_SYNC_PAYLOAD_BYTES = 7800;

export type SyncSubset = {
  version: 2;
  theme: {
    preset: HotTabSettings["theme"]["preset"];
    mode: HotTabSettings["theme"]["mode"];
    accent: string;
    backgroundType: HotTabSettings["theme"]["backgroundType"];
    backgroundValue: string;
    fontScale: number;
  };
  search: HotTabSettings["search"];
  widgets: WidgetConfig[];
};

export type SaveSettingsResult = {
  syncError?: string;
};

let syncWriteTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSyncSettings: HotTabSettings | null = null;
let lastSyncWriteError: string | undefined;
let lastWrittenSyncJson: string | undefined;
const syncWriteListeners = new Set<(error: string | undefined) => void>();

export function isDataBackgroundValue(value: string): boolean {
  return value.trim().toLowerCase().startsWith("data:");
}

export function toSyncSubset(settings: HotTabSettings): SyncSubset {
  const normalized = normalizeSettings(settings);
  let backgroundValue = normalized.theme.backgroundValue;
  if (
    isDataBackgroundValue(backgroundValue) ||
    backgroundValue.length > MAX_SYNC_BACKGROUND_CHARS
  ) {
    backgroundValue = "";
  }

  return {
    version: 2,
    theme: {
      preset: normalized.theme.preset,
      mode: normalized.theme.mode,
      accent: normalized.theme.accent,
      backgroundType: normalized.theme.backgroundType,
      backgroundValue,
      fontScale: normalized.theme.fontScale,
    },
    search: { ...normalized.search },
    widgets: normalized.widgets.map((widget) => ({ ...widget })),
  };
}

export function applySyncSubset(
  local: HotTabSettings,
  sync: SyncSubset | null | undefined,
): HotTabSettings {
  if (!sync || typeof sync !== "object") {
    return normalizeSettings(local);
  }

  const base = normalizeSettings(local);
  const syncTheme = sync.theme ?? base.theme;
  const incomingBackground =
    typeof syncTheme.backgroundValue === "string" ? syncTheme.backgroundValue : "";
  const keepLocalDataBackground =
    incomingBackground === "" && isDataBackgroundValue(base.theme.backgroundValue);

  return normalizeSettings({
    ...base,
    theme: {
      ...base.theme,
      preset: syncTheme.preset ?? base.theme.preset,
      mode: syncTheme.mode ?? base.theme.mode,
      accent: syncTheme.accent ?? base.theme.accent,
      fontScale: syncTheme.fontScale ?? base.theme.fontScale,
      backgroundType: keepLocalDataBackground
        ? base.theme.backgroundType
        : (syncTheme.backgroundType ?? base.theme.backgroundType),
      backgroundValue: keepLocalDataBackground ? base.theme.backgroundValue : incomingBackground,
    },
    search: {
      providerId: sync.search?.providerId ?? base.search.providerId,
      customTemplate: sync.search?.customTemplate ?? base.search.customTemplate,
    },
    widgets: Array.isArray(sync.widgets) ? sync.widgets : base.widgets,
    // Local-only fields intentionally preserved from base:
    // notesById, speedDialById, screenshot
  });
}

export function getLastSyncWriteError(): string | undefined {
  return lastSyncWriteError;
}

export function isOwnSyncWrite(subset: unknown): boolean {
  if (subset == null || lastWrittenSyncJson == null) return false;
  try {
    return canonicalJson(subset) === lastWrittenSyncJson;
  } catch {
    return false;
  }
}

/** UTF-8 byte length. Chrome Sync's per-item quota is 8,192 bytes. */
function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** Stable key order so echo detection still matches after Chrome round-trips the object. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item));
  }
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      sorted[key] = canonicalize(record[key]);
    }
    return sorted;
  }
  return value;
}

export function subscribeSyncWriteResult(
  listener: (error: string | undefined) => void,
): () => void {
  syncWriteListeners.add(listener);
  return () => {
    syncWriteListeners.delete(listener);
  };
}

function notifySyncWriteListeners(): void {
  for (const listener of syncWriteListeners) {
    listener(lastSyncWriteError);
  }
}

/** Test helper: clear debounce / echo state between cases. */
export function resetSyncWriteStateForTests(): void {
  if (syncWriteTimer) {
    clearTimeout(syncWriteTimer);
    syncWriteTimer = null;
  }
  pendingSyncSettings = null;
  lastSyncWriteError = undefined;
  lastWrittenSyncJson = undefined;
}

export async function loadSettings(): Promise<HotTabSettings> {
  try {
    if (isChromeExtension() && chrome?.storage?.local) {
      const localResult = await chrome.storage.local.get(STORAGE_KEY);
      let settings = normalizeSettings(localResult[STORAGE_KEY]);

      if (chrome.storage.sync) {
        try {
          const syncResult = await chrome.storage.sync.get(SYNC_STORAGE_KEY);
          const subset = syncResult[SYNC_STORAGE_KEY] as SyncSubset | undefined;
          if (subset) {
            settings = applySyncSubset(settings, subset);
          }
        } catch (error) {
          console.warn("Hot Tab could not read Chrome Sync; using device settings.", error);
          lastSyncWriteError = "Could not read Chrome Sync. Showing this device's settings.";
          notifySyncWriteListeners();
        }
      }

      return settings;
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(settings: HotTabSettings): Promise<SaveSettingsResult> {
  const normalized = normalizeSettings(settings);

  if (isChromeExtension() && chrome?.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
    scheduleSyncWrite(normalized);
    // syncError settles after debounce; use subscribeSyncWriteResult for live UI.
    return { syncError: lastSyncWriteError };
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return {};
}

function scheduleSyncWrite(settings: HotTabSettings): void {
  if (!chrome?.storage?.sync) return;
  pendingSyncSettings = settings;
  if (syncWriteTimer) clearTimeout(syncWriteTimer);
  syncWriteTimer = setTimeout(() => {
    void flushSyncWrite();
  }, SYNC_WRITE_DEBOUNCE_MS);
}

async function flushSyncWrite(): Promise<void> {
  const settings = pendingSyncSettings;
  pendingSyncSettings = null;
  syncWriteTimer = null;
  if (!settings || !chrome?.storage?.sync) return;

  const subset = toSyncSubset(settings);
  let json: string;
  try {
    json = canonicalJson(subset);
  } catch {
    lastSyncWriteError = "Could not serialize Chrome Sync payload.";
    notifySyncWriteListeners();
    return;
  }

  if (utf8ByteLength(json) > MAX_SYNC_PAYLOAD_BYTES) {
    lastSyncWriteError = "Chrome Sync quota exceeded for layout/theme payload.";
    notifySyncWriteListeners();
    return;
  }

  if (json === lastWrittenSyncJson) return;

  try {
    await chrome.storage.sync.set({ [SYNC_STORAGE_KEY]: subset });
    lastWrittenSyncJson = json;
    lastSyncWriteError = undefined;
    notifySyncWriteListeners();
  } catch {
    lastSyncWriteError = "Could not write to Chrome Sync (quota or sync disabled).";
    notifySyncWriteListeners();
  }
}

/** Flush pending debounced sync write immediately (tests / shutdown). */
export async function flushPendingSyncWrite(): Promise<void> {
  if (syncWriteTimer) {
    clearTimeout(syncWriteTimer);
    syncWriteTimer = null;
  }
  await flushSyncWrite();
}

export function subscribeSyncSettings(onSync: (subset: SyncSubset) => void): () => void {
  if (!isChromeExtension() || !chrome?.storage?.onChanged) {
    return () => {};
  }

  const listener = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
    if (areaName !== "sync") return;
    const change = changes[SYNC_STORAGE_KEY];
    if (!change || change.newValue == null) return;
    const subset = change.newValue as SyncSubset;
    if (isOwnSyncWrite(subset)) return;
    onSync(subset);
  };

  chrome.storage.onChanged.addListener(listener);
  return () => {
    chrome.storage.onChanged.removeListener(listener);
  };
}

export function exportSettings(settings: HotTabSettings): string {
  return JSON.stringify(normalizeSettings(settings), null, 2);
}

export function importSettings(json: string): HotTabSettings {
  return normalizeSettings(JSON.parse(json));
}

export function downloadSettingsFile(settings: HotTabSettings): void {
  const blob = new Blob([exportSettings(settings)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "hot-tab-settings.json";
  anchor.click();
  URL.revokeObjectURL(url);
}
