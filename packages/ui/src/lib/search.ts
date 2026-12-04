import { isChromeExtension } from "./platform";
import { resolveSearchTemplate, type HotTabSettings } from "./settings";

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

  const template = resolveSearchTemplate(settings) ?? "https://duckduckgo.com/?q={query}";
  const url = template.replace(/\{query\}/g, encodeURIComponent(trimmed));
  window.location.assign(url);
}
