import { describe, expect, test } from "bun:test";
import { buildSearchUrl } from "./search";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";

describe("buildSearchUrl", () => {
  test("returns null for empty or whitespace queries", () => {
    expect(buildSearchUrl("", DEFAULT_SETTINGS)).toBeNull();
    expect(buildSearchUrl("   ", DEFAULT_SETTINGS)).toBeNull();
  });

  test("substitutes {query} for known providers", () => {
    const settings = normalizeSettings({
      search: {
        providerId: "brave",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    });

    expect(buildSearchUrl("hello world", settings)).toBe(
      "https://search.brave.com/search?q=hello%20world",
    );
  });

  test("falls back to DuckDuckGo when browser provider has no chrome.search", () => {
    // browser provider resolves to null template; buildSearchUrl uses DDG fallback
    expect(buildSearchUrl("hot tab", DEFAULT_SETTINGS)).toBe("https://duckduckgo.com/?q=hot%20tab");
  });

  test("uses custom template with multiple {query} placeholders", () => {
    const settings = normalizeSettings({
      search: {
        providerId: "custom",
        customTemplate: "https://example.test/?q={query}&again={query}",
      },
    });

    expect(buildSearchUrl("a+b", settings)).toBe("https://example.test/?q=a%2Bb&again=a%2Bb");
  });
});
