import { afterEach, describe, expect, test } from "bun:test";
import { importSettings } from "./storage";
import {
  DEFAULT_SETTINGS,
  EXTENSION_ONLY_WIDGET_TYPES,
  THEME_PRESETS,
  addWidgetInstance,
  applyThemePreset,
  canAddWidget,
  isExtensionOnlyWidget,
  labelForWidgetInstance,
  labelForWidgetType,
  normalizeSettings,
  removeWidgetInstance,
  resolveSearchTemplate,
  type HotTabSettings,
} from "./settings";

type ChromeStub = {
  runtime?: { id?: string };
};

function setChrome(stub: ChromeStub | undefined) {
  Object.defineProperty(globalThis, "chrome", {
    value: stub,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: stub ? ({ chrome: stub } as Window & typeof globalThis) : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setChrome(undefined);
});

describe("normalizeSettings", () => {
  test("returns defaults for nullish and non-objects in the extension", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("oops")).toEqual(DEFAULT_SETTINGS);
  });

  test("maps browser provider to duckduckgo outside the extension", () => {
    setChrome(undefined);
    const next = normalizeSettings({
      search: {
        providerId: "browser",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    });
    expect(next.search.providerId).toBe("duckduckgo");
  });

  test("keeps browser provider inside the extension", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    const next = normalizeSettings({
      search: {
        providerId: "browser",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    });
    expect(next.search.providerId).toBe("browser");
  });

  test("clamps invalid providerId to the default", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    const next = normalizeSettings({
      search: {
        providerId: "not-a-provider" as HotTabSettings["search"]["providerId"],
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    });
    expect(next.search.providerId).toBe("browser");
  });

  test("merges partial theme and clamps fontScale", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    const next = normalizeSettings({
      theme: {
        mode: "dark",
        accent: "#ff0000",
        backgroundType: "solid",
        backgroundValue: "#111111",
        fontScale: 99,
      },
    });

    expect(next.theme.mode).toBe("dark");
    expect(next.theme.accent).toBe("#ff0000");
    expect(next.theme.fontScale).toBe(1.35);
    expect(next.theme.preset).toBe("default");
    expect(next.screenshot.copyToClipboard).toBe(false);
    expect(next.search).toEqual(DEFAULT_SETTINGS.search);
    expect(next.widgets).toEqual(DEFAULT_SETTINGS.widgets);
    expect(next.version).toBe(2);
  });

  test("applies hacker preset values on normalize", () => {
    const next = normalizeSettings({
      theme: {
        preset: "hacker",
        mode: "light",
        accent: "#ffffff",
        backgroundType: "image",
        backgroundValue: "https://example.com/x.png",
        fontScale: 1.1,
      },
    });

    expect(next.theme.preset).toBe("hacker");
    expect(next.theme.mode).toBe(THEME_PRESETS.hacker.mode);
    expect(next.theme.accent).toBe(THEME_PRESETS.hacker.accent);
    expect(next.theme.backgroundValue).toBe(THEME_PRESETS.hacker.backgroundValue);
    expect(next.theme.fontScale).toBe(1.1);
  });

  test("sorts widgets by order and keeps visibility defaults", () => {
    const next = normalizeSettings({
      widgets: [
        { id: "b", type: "notes", size: "s", order: 2 },
        { id: "a", type: "clock", size: "m", visible: false, order: 0 },
      ],
    });

    expect(next.widgets.map((widget) => widget.id)).toEqual([
      "a",
      "b",
      "search",
      "speedDial",
      "bookmarks",
      "topSites",
      "googleKeep",
    ]);
    expect(next.widgets[0]?.visible).toBe(false);
    expect(next.widgets[1]?.visible).toBe(true);
  });

  test("appends bookmarks, topSites, and googleKeep when upgrading older settings", () => {
    const next = normalizeSettings({
      widgets: [
        { id: "search", type: "search", size: "l", visible: true, order: 0 },
        { id: "clock", type: "clock", size: "m", visible: true, order: 1 },
        { id: "speedDial", type: "speedDial", size: "l", visible: true, order: 2 },
        { id: "notes", type: "notes", size: "m", visible: true, order: 3 },
      ],
    });

    expect(next.widgets.map((widget) => widget.type)).toEqual([
      "search",
      "clock",
      "speedDial",
      "notes",
      "bookmarks",
      "topSites",
      "googleKeep",
    ]);
    expect(next.widgets.find((widget) => widget.type === "googleKeep")?.visible).toBe(false);
  });

  test("migrates v1 notes and speedDial globals into instance maps", () => {
    const next = normalizeSettings({
      version: 1,
      widgets: [
        { id: "search", type: "search", size: "l", visible: true, order: 0 },
        { id: "clock", type: "clock", size: "m", visible: true, order: 1 },
        { id: "speedDial", type: "speedDial", size: "l", visible: true, order: 2 },
        { id: "notes", type: "notes", size: "m", visible: true, order: 3 },
      ],
      notes: "legacy pad",
      speedDial: [{ id: "x", title: "Example", url: "https://example.test/" }],
    });

    expect(next.version).toBe(2);
    expect(next.notesById.notes).toBe("legacy pad");
    expect(next.speedDialById.speedDial).toEqual([
      { id: "x", title: "Example", url: "https://example.test/" },
    ]);
    expect((next as { notes?: string }).notes).toBeUndefined();
    expect((next as { speedDial?: unknown }).speedDial).toBeUndefined();
  });

  test("collapses duplicate single-instance widgets to one", () => {
    const next = normalizeSettings({
      widgets: [
        { id: "search-a", type: "search", size: "l", visible: true, order: 0 },
        { id: "search-b", type: "search", size: "m", visible: true, order: 1 },
        { id: "clock", type: "clock", size: "m", visible: true, order: 2 },
      ],
    });

    expect(next.widgets.filter((widget) => widget.type === "search")).toHaveLength(1);
    expect(next.widgets.find((widget) => widget.type === "search")?.id).toBe("search-a");
  });

  test("keeps multiple notes instances up to the cap", () => {
    const next = normalizeSettings({
      widgets: [
        { id: "notes-1", type: "notes", size: "m", visible: true, order: 0 },
        { id: "notes-2", type: "notes", size: "m", visible: true, order: 1 },
        { id: "notes-3", type: "notes", size: "m", visible: true, order: 2 },
        { id: "notes-4", type: "notes", size: "m", visible: true, order: 3 },
        { id: "notes-5", type: "notes", size: "m", visible: true, order: 4 },
      ],
      notesById: {
        "notes-1": "one",
        "notes-2": "two",
        "notes-3": "three",
        "notes-4": "four",
        "notes-5": "five",
      },
    });

    const notes = next.widgets.filter((widget) => widget.type === "notes");
    expect(notes).toHaveLength(4);
    expect(next.notesById["notes-1"]).toBe("one");
    expect(next.notesById["notes-4"]).toBe("four");
    expect(next.notesById["notes-5"]).toBeUndefined();
  });
});

describe("widget instances", () => {
  test("addWidgetInstance creates a second notes board", () => {
    const next = addWidgetInstance(DEFAULT_SETTINGS, "notes");
    const notes = next.widgets.filter((widget) => widget.type === "notes");
    expect(notes).toHaveLength(2);
    const added = notes.find((widget) => widget.id !== "notes");
    expect(added).toBeTruthy();
    expect(next.notesById[added!.id]).toBe("");
  });

  test("canAddWidget respects the multi-instance cap", () => {
    let settings = DEFAULT_SETTINGS;
    for (let i = 0; i < 3; i += 1) {
      settings = addWidgetInstance(settings, "notes");
    }
    expect(settings.widgets.filter((widget) => widget.type === "notes")).toHaveLength(4);
    expect(canAddWidget(settings, "notes")).toBe(false);
    expect(addWidgetInstance(settings, "notes")).toEqual(settings);
  });

  test("canAddWidget blocks a second search", () => {
    expect(canAddWidget(DEFAULT_SETTINGS, "search")).toBe(false);
  });

  test("googleKeep is extension-only and single-instance", () => {
    expect(isExtensionOnlyWidget("googleKeep")).toBe(true);
    expect(EXTENSION_ONLY_WIDGET_TYPES).toContain("googleKeep");
    expect(labelForWidgetType("googleKeep")).toBe("Google Keep");
    expect(DEFAULT_SETTINGS.widgets.find((widget) => widget.type === "googleKeep")).toEqual({
      id: "googleKeep",
      type: "googleKeep",
      size: "m",
      visible: false,
      order: 6,
    });

    setChrome({ runtime: { id: "hot-tab-test" } });
    expect(canAddWidget(DEFAULT_SETTINGS, "googleKeep")).toBe(false);

    setChrome(undefined);
    expect(canAddWidget(DEFAULT_SETTINGS, "googleKeep")).toBe(false);

    const withoutKeep: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      widgets: DEFAULT_SETTINGS.widgets.filter((widget) => widget.type !== "googleKeep"),
    };
    setChrome({ runtime: { id: "hot-tab-test" } });
    expect(canAddWidget(withoutKeep, "googleKeep")).toBe(true);
    const added = addWidgetInstance(withoutKeep, "googleKeep");
    expect(added.widgets.filter((widget) => widget.type === "googleKeep")).toHaveLength(1);
    expect(added.widgets.find((widget) => widget.type === "googleKeep")?.size).toBe("m");

    setChrome(undefined);
    expect(canAddWidget(withoutKeep, "googleKeep")).toBe(false);
  });

  test("removeWidgetInstance drops the payload map entry", () => {
    const withExtra = addWidgetInstance(DEFAULT_SETTINGS, "notes");
    const extraId = withExtra.widgets.find(
      (widget) => widget.type === "notes" && widget.id !== "notes",
    )!.id;
    const next = removeWidgetInstance(
      {
        ...withExtra,
        notesById: { ...withExtra.notesById, [extraId]: "scratch" },
      },
      extraId,
    );
    expect(next.widgets.some((widget) => widget.id === extraId)).toBe(false);
    expect(next.notesById[extraId]).toBeUndefined();
  });

  test("labelForWidgetInstance numbers duplicates", () => {
    const withExtra = addWidgetInstance(DEFAULT_SETTINGS, "notes");
    const ordered = [...withExtra.widgets].sort((a, b) => a.order - b.order);
    const notes = ordered.filter((widget) => widget.type === "notes");
    expect(labelForWidgetInstance(withExtra.widgets, notes[0]!)).toBe("Notes");
    expect(labelForWidgetInstance(withExtra.widgets, notes[1]!)).toBe("Notes 2");
  });
});

describe("applyThemePreset", () => {
  test("fills hacker colors and keeps other settings", () => {
    const next = applyThemePreset(
      { ...DEFAULT_SETTINGS, notesById: { notes: "keep me" } },
      "hacker",
    );
    expect(next.notesById.notes).toBe("keep me");
    expect(next.theme.preset).toBe("hacker");
    expect(next.theme.accent).toBe(THEME_PRESETS.hacker.accent);
  });

  test("default preset only flips the preset id", () => {
    const themed = applyThemePreset(DEFAULT_SETTINGS, "paper");
    const back = applyThemePreset(themed, "default");
    expect(back.theme.preset).toBe("default");
    expect(back.theme.accent).toBe(THEME_PRESETS.paper.accent);
  });
});

describe("importSettings", () => {
  test("imports a valid settings JSON payload", () => {
    const payload: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      notesById: { notes: "hello" },
      screenshot: { copyToClipboard: true },
      search: {
        providerId: "ecosia",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    };

    expect(importSettings(JSON.stringify(payload)).notesById.notes).toBe("hello");
    expect(importSettings(JSON.stringify(payload)).search.providerId).toBe("ecosia");
    expect(importSettings(JSON.stringify(payload)).screenshot.copyToClipboard).toBe(true);
  });

  test("throws on malformed JSON", () => {
    expect(() => importSettings("{not-json")).toThrow();
  });

  test("normalizes empty object JSON to defaults in the extension", () => {
    setChrome({ runtime: { id: "hot-tab-test" } });
    expect(importSettings("{}")).toEqual(DEFAULT_SETTINGS);
  });

  test("maps browser provider to duckduckgo when importing on PWA", () => {
    setChrome(undefined);
    const payload = {
      ...DEFAULT_SETTINGS,
      search: {
        providerId: "browser" as const,
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    };
    expect(importSettings(JSON.stringify(payload)).search.providerId).toBe("duckduckgo");
  });

  test("imports legacy v1 JSON with top-level notes", () => {
    const legacy = {
      version: 1,
      theme: DEFAULT_SETTINGS.theme,
      search: { providerId: "ecosia", customTemplate: DEFAULT_SETTINGS.search.customTemplate },
      screenshot: { copyToClipboard: false },
      widgets: DEFAULT_SETTINGS.widgets,
      notes: "from v1",
      speedDial: [{ id: "a", title: "A", url: "https://a.test/" }],
    };
    const next = importSettings(JSON.stringify(legacy));
    expect(next.version).toBe(2);
    expect(next.notesById.notes).toBe("from v1");
    expect(next.speedDialById.speedDial).toEqual([{ id: "a", title: "A", url: "https://a.test/" }]);
  });
});

describe("resolveSearchTemplate", () => {
  test("returns null for browser default provider", () => {
    expect(resolveSearchTemplate(DEFAULT_SETTINGS)).toBeNull();
  });

  test("returns provider template and custom template", () => {
    const ddg = normalizeSettings({
      search: { providerId: "duckduckgo", customTemplate: "https://x/?q={query}" },
    });
    expect(resolveSearchTemplate(ddg)).toBe("https://duckduckgo.com/?q={query}");

    const custom = normalizeSettings({
      search: {
        providerId: "custom",
        customTemplate: "https://example.test/find?q={query}",
      },
    });
    expect(resolveSearchTemplate(custom)).toBe("https://example.test/find?q={query}");
  });
});
