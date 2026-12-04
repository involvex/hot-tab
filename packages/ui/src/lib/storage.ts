import { isChromeExtension } from "./platform";
import { DEFAULT_SETTINGS, normalizeSettings, type HotTabSettings } from "./settings";

const STORAGE_KEY = "hot-tab.settings";

export async function loadSettings(): Promise<HotTabSettings> {
  try {
    if (isChromeExtension() && chrome?.storage?.local) {
      const result = await chrome.storage.local.get(STORAGE_KEY);
      return normalizeSettings(result[STORAGE_KEY]);
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(settings: HotTabSettings): Promise<void> {
  const normalized = normalizeSettings(settings);

  if (isChromeExtension() && chrome?.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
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
