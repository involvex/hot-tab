import { afterEach, describe, expect, mock, test } from "bun:test";
import { runSearch } from "./search";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";

type ChromeStub = {
  runtime?: { id?: string };
  tabs?: {
    createSplit?: (tabIds: [number, number]) => Promise<number>;
    query?: (queryInfo: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]>;
    create?: (createProperties: chrome.tabs.CreateProperties) => Promise<chrome.tabs.Tab>;
  };
  search?: {
    query?: (queryInfo: chrome.search.QueryInfo) => Promise<void>;
  };
};

function setChrome(stub: ChromeStub | undefined) {
  Object.defineProperty(globalThis, "chrome", {
    value: stub,
    configurable: true,
    writable: true,
  });
  // detectPlatform() requires window before it can see chrome.runtime.id
  Object.defineProperty(globalThis, "window", {
    value: stub
      ? ({
          chrome: stub,
          location: { assign: () => undefined },
        } as unknown as Window & typeof globalThis)
      : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setChrome(undefined);
  mock.restore();
});

describe("runSearch split path", () => {
  test("opens the template URL in split when options.split is set", async () => {
    const creates: chrome.tabs.CreateProperties[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
        query: async () => [{ id: 7 } as chrome.tabs.Tab],
        create: async (props) => {
          creates.push(props);
          return { id: 8 } as chrome.tabs.Tab;
        },
      },
      search: {
        query: async () => {
          throw new Error("browser search should not run when split succeeds");
        },
      },
    });

    const settings = normalizeSettings({
      search: {
        providerId: "brave",
        customTemplate: DEFAULT_SETTINGS.search.customTemplate,
      },
    });

    await runSearch("hot tab", settings, { split: true });

    expect(creates).toEqual([
      {
        url: "https://search.brave.com/search?q=hot%20tab",
        splitWithTabId: 7,
        active: true,
      },
    ]);
  });

  test("falls back to chrome.search when split is requested but unsupported", async () => {
    const queries: chrome.search.QueryInfo[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {},
      search: {
        query: async (info) => {
          queries.push(info);
        },
      },
    });

    await runSearch("fallback", DEFAULT_SETTINGS, { split: true });

    expect(queries).toEqual([
      {
        text: "fallback",
        disposition: "CURRENT_TAB",
      },
    ]);
  });

  test("no-ops on empty query even with split", async () => {
    let created = false;
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
        query: async () => [{ id: 1 } as chrome.tabs.Tab],
        create: async () => {
          created = true;
          return { id: 2 } as chrome.tabs.Tab;
        },
      },
    });

    await runSearch("   ", DEFAULT_SETTINGS, { split: true });
    expect(created).toBe(false);
  });
});
