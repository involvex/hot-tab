import { useState, type FormEvent } from "react";
import { runSearch } from "../lib/search";
import { SEARCH_PROVIDERS, type HotTabSettings, type SearchProviderId } from "../lib/settings";
import { isChromeExtension } from "../lib/platform";
import { supportsSplitView } from "../lib/split";

type Props = {
  settings: HotTabSettings;
  onProviderChange: (providerId: SearchProviderId) => void;
};

export function SearchWidget({ settings, onProviderChange }: Props) {
  const [query, setQuery] = useState("");
  const providers = SEARCH_PROVIDERS.filter(
    (provider) => !(provider.extensionOnly && !isChromeExtension()),
  );
  const splitAvailable = supportsSplitView();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await runSearch(query, settings);
  }

  async function onSplitSearch() {
    await runSearch(query, settings, { split: true });
  }

  return (
    <section className="widget search-widget">
      <form className="search-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="hot-tab-search">
          Search
        </label>
        <input
          id="hot-tab-search"
          className="search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the web…"
          autoFocus
          autoComplete="off"
        />
        <select
          className="search-provider"
          value={
            providers.some((p) => p.id === settings.search.providerId)
              ? settings.search.providerId
              : "duckduckgo"
          }
          onChange={(event) => onProviderChange(event.target.value as SearchProviderId)}
          aria-label="Search provider"
        >
          {providers.map((provider) => (
            <option key={provider.id} value={provider.id}>
              {provider.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn primary">
          Search
        </button>
        {splitAvailable ? (
          <button type="button" className="btn" onClick={() => void onSplitSearch()}>
            Split
          </button>
        ) : null}
      </form>
    </section>
  );
}
