import { afterEach, describe, expect, test } from "bun:test";
import { GOOGLE_KEEP_URL, openGoogleKeep } from "./google-keep";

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
  Object.defineProperty(globalThis, "window", {
    value: stub
      ? ({
          chrome: stub,
          open: (...args: unknown[]) => {
            opened.push(args);
            return null;
          },
        } as unknown as Window & typeof globalThis)
      : ({
          open: (...args: unknown[]) => {
            opened.push(args);
            return null;
          },
        } as unknown as Window & typeof globalThis),
    configurable: true,
    writable: true,
  });
}

const opened: unknown[][] = [];

afterEach(() => {
  opened.length = 0;
  setChrome(undefined);
});

describe("openGoogleKeep", () => {
  test("creates a tab in the extension", async () => {
    const created: chrome.tabs.CreateProperties[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        create: async (props) => {
          created.push(props);
          return { id: 1 } as chrome.tabs.Tab;
        },
      },
    });

    await expect(openGoogleKeep("tab")).resolves.toBe(true);
    expect(created).toEqual([{ url: GOOGLE_KEEP_URL, active: true }]);
    expect(opened).toHaveLength(0);
  });

  test("uses split when requested and supported", async () => {
    const created: chrome.tabs.CreateProperties[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      tabs: {
        createSplit: async () => 1,
        query: async () => [{ id: 42 } as chrome.tabs.Tab],
        create: async (props) => {
          created.push(props);
          return { id: 2 } as chrome.tabs.Tab;
        },
      },
    });

    await expect(openGoogleKeep("split")).resolves.toBe(true);
    expect(created).toEqual([
      {
        url: GOOGLE_KEEP_URL,
        splitWithTabId: 42,
        active: true,
      },
    ]);
  });

  test("falls back to window.open outside the extension", async () => {
    setChrome(undefined);
    await expect(openGoogleKeep("tab")).resolves.toBe(true);
    expect(opened).toEqual([[GOOGLE_KEEP_URL, "_blank", "noopener,noreferrer"]]);
  });
});
