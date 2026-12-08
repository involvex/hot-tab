import { afterEach, describe, expect, test } from "bun:test";
import { openUrlInSplit, splitWithActiveTab, supportsSplitView } from "./split";

type ChromeStub = {
  runtime?: { id?: string };
  tabs?: {
    createSplit?: (tabIds: [number, number]) => Promise<number>;
    query?: (queryInfo: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]>;
    create?: (createProperties: chrome.tabs.CreateProperties) => Promise<chrome.tabs.Tab>;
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
    value: stub ? ({ chrome: stub } as Window & typeof globalThis) : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setChrome(undefined);
});

describe("supportsSplitView", () => {
  test("returns false outside a Chrome extension", () => {
    setChrome(undefined);
    expect(supportsSplitView()).toBe(false);
  });

  test("returns false when chrome.tabs.createSplit is missing", () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {},
    });
    expect(supportsSplitView()).toBe(false);
  });

  test("returns true when createSplit is a function", () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
      },
    });
    expect(supportsSplitView()).toBe(true);
  });
});

describe("openUrlInSplit", () => {
  test("returns false when split view is unsupported", async () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {},
    });
    expect(await openUrlInSplit("https://example.test")).toBe(false);
  });

  test("creates a tab with splitWithTabId when supported", async () => {
    const creates: chrome.tabs.CreateProperties[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
        query: async () => [{ id: 42 } as chrome.tabs.Tab],
        create: async (props) => {
          creates.push(props);
          return { id: 99 } as chrome.tabs.Tab;
        },
      },
    });

    expect(await openUrlInSplit("https://example.test/q")).toBe(true);
    expect(creates).toEqual([
      {
        url: "https://example.test/q",
        splitWithTabId: 42,
        active: true,
      },
    ]);
  });

  test("returns false when there is no active tab id", async () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
        query: async () => [{} as chrome.tabs.Tab],
        create: async () => {
          throw new Error("should not create");
        },
      },
    });
    expect(await openUrlInSplit("https://example.test")).toBe(false);
  });
});

describe("splitWithActiveTab", () => {
  test("pairs the source tab with the current active tab", async () => {
    const pairs: Array<[number, number]> = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async (tabIds) => {
          pairs.push(tabIds);
          return 3;
        },
        query: async () => [{ id: 8 } as chrome.tabs.Tab],
      },
    });

    expect(await splitWithActiveTab(7)).toBe(true);
    expect(pairs).toEqual([[7, 8]]);
  });

  test("returns false when the active tab is the source tab", async () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => {
          throw new Error("should not split the same tab");
        },
        query: async () => [{ id: 7 } as chrome.tabs.Tab],
      },
    });

    expect(await splitWithActiveTab(7)).toBe(false);
  });
});
