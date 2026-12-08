import { afterEach, describe, expect, test } from "bun:test";
import { hasPermission, requestPermission } from "./chrome-permissions";

type ChromeStub = {
  runtime?: { id?: string };
  permissions?: {
    contains?: (permissions: chrome.permissions.Permissions) => Promise<boolean>;
    request?: (permissions: chrome.permissions.Permissions) => Promise<boolean>;
  };
};

function setChrome(stub: ChromeStub | undefined) {
  Object.defineProperty(globalThis, "chrome", {
    value: stub,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: stub ? ({ chrome: stub } as Window & typeof globalThis) : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setChrome(undefined);
});

describe("hasPermission", () => {
  test("returns false outside a Chrome extension", async () => {
    setChrome(undefined);
    expect(await hasPermission("bookmarks")).toBe(false);
  });

  test("returns contains() result for bookmarks", async () => {
    setChrome({
      runtime: { id: "hot-tab-test" },
      permissions: {
        contains: async (permissions) => permissions.permissions?.[0] === "bookmarks",
      },
    });
    expect(await hasPermission("bookmarks")).toBe(true);
    expect(await hasPermission("topSites")).toBe(false);
  });
});

describe("requestPermission", () => {
  test("returns false outside a Chrome extension", async () => {
    setChrome(undefined);
    expect(await requestPermission("topSites")).toBe(false);
  });

  test("forwards the permission name to chrome.permissions.request", async () => {
    const requested: string[] = [];
    setChrome({
      runtime: { id: "hot-tab-test" },
      permissions: {
        request: async (permissions) => {
          requested.push(...(permissions.permissions ?? []));
          return true;
        },
      },
    });

    expect(await requestPermission("topSites")).toBe(true);
    expect(requested).toEqual(["topSites"]);
  });
});
