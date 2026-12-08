import { isChromeExtension } from "./platform";
import { resolveSearchTemplate, type HotTabSettings } from "./settings";
import { openUrlInSplit, splitWithActiveTab, supportsSplitView } from "./split";

/** Build a navigable search URL, or null when the query is empty. */
export function buildSearchUrl(query: string, settings: HotTabSettings): string | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const template = resolveSearchTemplate(settings) ?? "https://duckduckgo.com/?q={query}";
  return template.replace(/\{query\}/g, encodeURIComponent(trimmed));
}

export async function runSearch(
  query: string,
  settings: HotTabSettings,
  options: { split?: boolean } = {},
): Promise<void> {
  const trimmed = query.trim();
  if (!trimmed) return;

  const useBrowserDefault = settings.search.providerId === "browser" && isChromeExtension();

  if (options.split && supportsSplitView()) {
    // Browser default has no template URL — open via chrome.search, then pair tabs.
    // Never fall through to the DuckDuckGo URL helper on this path.
    if (useBrowserDefault && chrome?.search?.query) {
      const [source] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.search.query({
        text: trimmed,
        disposition: "NEW_TAB",
      });
      if (source?.id) {
        await splitWithActiveTab(source.id);
      }
      return;
    }

    const url = buildSearchUrl(query, settings);
    if (url && (await openUrlInSplit(url))) return;
  }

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
