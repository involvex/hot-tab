import { isChromeExtension } from "./platform";
import { resolveSearchTemplate, type HotTabSettings } from "./settings";

/** Build a navigable search URL, or null when the query is empty. */
export function buildSearchUrl(query: string, settings: HotTabSettings): string | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const template = resolveSearchTemplate(settings) ?? "https://duckduckgo.com/?q={query}";
  return template.replace(/\{query\}/g, encodeURIComponent(trimmed));
}

export async function runSearch(query: string, settings: HotTabSettings): Promise<void> {
  const trimmed = query.trim();
  if (!trimmed) return;

  const useBrowserDefault = settings.search.providerId === "browser" && isChromeExtension();

  if (useBrowserDefault && chrome?.search?.query) {
    await chrome.search.query({
      text: trimmed,
      disposition: "CURRENT_TAB",
    });
    return;
  }

  const url = buildSearchUrl(query, settings);
  if (!url) return;
  window.location.assign(url);
}
