import { afterEach, describe, expect, test } from "bun:test";
import { DEFAULT_SETTINGS, type HotTabSettings } from "./settings";
import {
  MAX_SYNC_BACKGROUND_CHARS,
  STORAGE_KEY,
  SYNC_STORAGE_KEY,
  applySyncSubset,
  flushPendingSyncWrite,
  getLastSyncWriteError,
  isOwnSyncWrite,
  loadSettings,
  resetSyncWriteStateForTests,
  saveSettings,
  toSyncSubset,
} from "./storage";

type StorageArea = {
  get: (keys?: string | string[] | null) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
};

function setChrome(
  stub:
    | {
        runtime?: { id?: string };
        storage?: {
          local?: StorageArea;
          sync?: StorageArea;
          onChanged?: {
            addListener: (listener: (...args: unknown[]) => void) => void;
            removeListener: (listener: (...args: unknown[]) => void) => void;
          };
        };
      }
    | undefined,
) {
  Object.defineProperty(globalThis, "chrome", {
    value: stub,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: stub ? ({ chrome: stub } as Window & typeof globalThis) : globalThis,
    configurable: true,
    writable: true,
  });
}

function memoryArea(initial: Record<string, unknown> = {}): StorageArea & {
  data: Record<string, unknown>;
} {
  const data = { ...initial };
  return {
    data,
    async get(keys) {
      if (keys == null) return { ...data };
      const list = typeof keys === "string" ? [keys] : keys;
      const out: Record<string, unknown> = {};
      for (const key of list) {
        if (key in data) out[key] = data[key];
      }
      return out;
    },
    async set(items) {
      Object.assign(data, items);
    },
  };
}

afterEach(() => {
  resetSyncWriteStateForTests();
  setChrome(undefined);
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
});

describe("toSyncSubset", () => {
  test("includes theme tokens, search, and widgets", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    const subset = toSyncSubset(DEFAULT_SETTINGS);
    expect(subset.version).toBe(2);
    expect(subset.theme.accent).toBe(DEFAULT_SETTINGS.theme.accent);
    expect(subset.search.providerId).toBe("browser");
    expect(subset.widgets.length).toBe(DEFAULT_SETTINGS.widgets.length);
    expect("notesById" in subset).toBe(false);
    expect("screenshot" in subset).toBe(false);
  });

  test("strips data: backgrounds from sync payload", () => {
    const settings: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        backgroundType: "image",
        backgroundValue: "data:image/png;base64,aaaa",
      },
    };
    const subset = toSyncSubset(settings);
    expect(subset.theme.backgroundType).toBe("image");
    expect(subset.theme.backgroundValue).toBe("");
  });

  test("strips oversized background URLs", () => {
    const settings: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        backgroundType: "image",
        backgroundValue: `https://example.com/${"x".repeat(MAX_SYNC_BACKGROUND_CHARS + 10)}.png`,
      },
    };
    expect(toSyncSubset(settings).theme.backgroundValue).toBe("");
  });
});

describe("applySyncSubset", () => {
  test("overlays syncable fields and keeps local notes and screenshot", () => {
    const local: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      notesById: { notes: "device note" },
      screenshot: { copyToClipboard: true },
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#111111" },
    };
    const sync = toSyncSubset({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#ff00aa", mode: "dark" },
      search: { providerId: "ecosia", customTemplate: "https://www.ecosia.org/search?q={query}" },
    });

    const merged = applySyncSubset(local, sync);
    expect(merged.theme.accent).toBe("#ff00aa");
    expect(merged.theme.mode).toBe("dark");
    expect(merged.search.providerId).toBe("ecosia");
    expect(merged.notesById.notes).toBe("device note");
    expect(merged.screenshot.copyToClipboard).toBe(true);
  });

  test("keeps local data: background when sync backgroundValue is empty", () => {
    const local: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      theme: {
        ...DEFAULT_SETTINGS.theme,
        backgroundType: "image",
        backgroundValue: "data:image/png;base64,bbbb",
      },
    };
    const sync = toSyncSubset(local);
    expect(sync.theme.backgroundValue).toBe("");
    const merged = applySyncSubset(local, sync);
    expect(merged.theme.backgroundValue).toBe("data:image/png;base64,bbbb");
    expect(merged.theme.backgroundType).toBe("image");
  });
});

describe("loadSettings / saveSettings", () => {
  test("PWA path uses localStorage only", async () => {
    setChrome(undefined);
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    // Bun test has no DOM localStorage; install a minimal stub.
    (globalThis as { localStorage?: typeof mockStorage }).localStorage = mockStorage;

    const next = {
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#abcdef" },
    };
    await saveSettings(next);
    const raw = mockStorage.getItem(STORAGE_KEY);
    expect(raw).toContain("#abcdef");
    const loaded = await loadSettings();
    expect(loaded.theme.accent).toBe("#abcdef");
  });

  test("extension writes local immediately and sync after debounce", async () => {
    const local = memoryArea();
    const sync = memoryArea();
    setChrome({
      runtime: { id: "hot-tab-test" },
      storage: { local, sync },
    });

    const next = {
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#00ffaa" },
      notesById: { notes: "stay local" },
    };
    await saveSettings(next);
    expect((local.data[STORAGE_KEY] as HotTabSettings).theme.accent).toBe("#00ffaa");
    expect(sync.data[SYNC_STORAGE_KEY]).toBeUndefined();

    await flushPendingSyncWrite();
    const subset = sync.data[SYNC_STORAGE_KEY] as { theme: { accent: string } };
    expect(subset.theme.accent).toBe("#00ffaa");
    expect("notesById" in (sync.data[SYNC_STORAGE_KEY] as object)).toBe(false);
  });

  test("load overlays sync subset onto local", async () => {
    const localSettings: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      notesById: { notes: "local only" },
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#111111" },
    };
    const syncSubset = toSyncSubset({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#222222", mode: "light" },
    });
    const local = memoryArea({ [STORAGE_KEY]: localSettings });
    const sync = memoryArea({ [SYNC_STORAGE_KEY]: syncSubset });
    setChrome({
      runtime: { id: "hot-tab-test" },
      storage: { local, sync },
    });

    const loaded = await loadSettings();
    expect(loaded.theme.accent).toBe("#222222");
    expect(loaded.theme.mode).toBe("light");
    expect(loaded.notesById.notes).toBe("local only");
  });

  test("sync read failure keeps local settings and records an error", async () => {
    const localSettings: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#111111" },
    };
    const local = memoryArea({ [STORAGE_KEY]: localSettings });
    const sync: StorageArea = {
      async get() {
        throw new Error("sync disabled");
      },
      async set() {
        throw new Error("sync disabled");
      },
    };
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    setChrome({
      runtime: { id: "hot-tab-test" },
      storage: { local, sync },
    });

    try {
      const loaded = await loadSettings();
      expect(loaded.theme.accent).toBe("#111111");
      expect(getLastSyncWriteError()).toBe(
        "Could not read Chrome Sync. Showing this device's settings.",
      );
      expect(warnings.length).toBe(1);
    } finally {
      console.warn = originalWarn;
    }
  });

  test("rejects a payload that fits in UTF-16 length but exceeds the UTF-8 byte quota", async () => {
    const local = memoryArea();
    const sync = memoryArea();
    setChrome({
      runtime: { id: "hot-tab-test" },
      storage: { local, sync },
    });

    // Each emoji is 2 UTF-16 code units and 4 UTF-8 bytes, so string length
    // stays under the old char cap while the encoded payload does not.
    await saveSettings({
      ...DEFAULT_SETTINGS,
      search: {
        providerId: "duckduckgo",
        customTemplate: `https://example.com/?q={query}${"😀".repeat(2000)}`,
      },
    });
    await flushPendingSyncWrite();

    expect(sync.data[SYNC_STORAGE_KEY]).toBeUndefined();
    expect(getLastSyncWriteError()).toBe("Chrome Sync quota exceeded for layout/theme payload.");
  });

  test("treats a reordered copy of the last sync write as our own", async () => {
    const local = memoryArea();
    const sync = memoryArea();
    setChrome({
      runtime: { id: "hot-tab-test" },
      storage: { local, sync },
    });

    await saveSettings({
      ...DEFAULT_SETTINGS,
      theme: { ...DEFAULT_SETTINGS.theme, accent: "#00ffaa" },
    });
    await flushPendingSyncWrite();

    const stored = sync.data[SYNC_STORAGE_KEY] as Record<string, unknown>;
    const reordered = {
      widgets: stored.widgets,
      search: stored.search,
      theme: stored.theme,
      version: stored.version,
    };
    expect(isOwnSyncWrite(reordered)).toBe(true);
    expect(isOwnSyncWrite({ ...reordered, version: 1 })).toBe(false);
  });
});
