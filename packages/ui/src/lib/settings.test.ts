import { describe, expect, test } from "bun:test";
import { importSettings } from "./storage";
import {
  DEFAULT_SETTINGS,
  THEME_PRESETS,
  applyThemePreset,
  normalizeSettings,
  resolveSearchTemplate,
  type HotTabSettings,
} from "./settings";

describe("normalizeSettings", () => {
  test("returns defaults for nullish and non-objects", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("oops")).toEqual(DEFAULT_SETTINGS);
  });

  test("merges partial theme and clamps fontScale", () => {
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
    ]);
    expect(next.widgets[0]?.visible).toBe(false);
    expect(next.widgets[1]?.visible).toBe(true);
  });

  test("appends bookmarks and topSites when upgrading older settings", () => {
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
    ]);
  });
});

describe("applyThemePreset", () => {
  test("fills hacker colors and keeps other settings", () => {
    const next = applyThemePreset({ ...DEFAULT_SETTINGS, notes: "keep me" }, "hacker");
    expect(next.notes).toBe("keep me");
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
      notes: "hello",
      screenshot: { copyToClipboard: true },
      search: {
        providerId: "ecosia",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    };

    expect(importSettings(JSON.stringify(payload)).notes).toBe("hello");
    expect(importSettings(JSON.stringify(payload)).search.providerId).toBe("ecosia");
    expect(importSettings(JSON.stringify(payload)).screenshot.copyToClipboard).toBe(true);
  });

  test("throws on malformed JSON", () => {
    expect(() => importSettings("{not-json")).toThrow();
  });

  test("normalizes empty object JSON to defaults", () => {
    expect(importSettings("{}")).toEqual(DEFAULT_SETTINGS);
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
