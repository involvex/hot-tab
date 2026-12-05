import { describe, expect, test } from "bun:test";
import { importSettings } from "./storage";
import {
  DEFAULT_SETTINGS,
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
    expect(next.search).toEqual(DEFAULT_SETTINGS.search);
    expect(next.widgets).toEqual(DEFAULT_SETTINGS.widgets);
  });

  test("sorts widgets by order and keeps visibility defaults", () => {
    const next = normalizeSettings({
      widgets: [
        { id: "b", type: "notes", size: "s", order: 2 },
        { id: "a", type: "clock", size: "m", visible: false, order: 0 },
      ],
    });

    expect(next.widgets.map((widget) => widget.id)).toEqual(["a", "b"]);
    expect(next.widgets[0]?.visible).toBe(false);
    expect(next.widgets[1]?.visible).toBe(true);
  });
});

describe("importSettings", () => {
  test("imports a valid settings JSON payload", () => {
    const payload: HotTabSettings = {
      ...DEFAULT_SETTINGS,
      notes: "hello",
      search: {
        providerId: "ecosia",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    };

    expect(importSettings(JSON.stringify(payload)).notes).toBe("hello");
    expect(importSettings(JSON.stringify(payload)).search.providerId).toBe("ecosia");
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
