import { afterEach, describe, expect, test } from "bun:test";
import { loadBookmarkBarLinks, loadTopSiteLinks } from "./chrome-links";

type ChromeStub = {
  bookmarks?: {
    getChildren?: (id: string) => Promise<chrome.bookmarks.BookmarkTreeNode[]>;
  };
  topSites?: {
    get?: () => Promise<chrome.topSites.MostVisitedURL[]>;
  };
};

function setChrome(stub: ChromeStub | undefined) {
  Object.defineProperty(globalThis, "chrome", {
    value: stub,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  setChrome(undefined);
});

describe("loadBookmarkBarLinks", () => {
  test("returns empty when bookmarks API is missing", async () => {
    setChrome({});
    expect(await loadBookmarkBarLinks()).toEqual([]);
  });

  test("maps bookmark bar URLs and skips folders", async () => {
    setChrome({
      bookmarks: {
        getChildren: async (id) => {
          expect(id).toBe("1");
          return [
            { id: "10", title: "MDN", url: "https://developer.mozilla.org/" },
            { id: "11", title: "Folder" },
            { id: "12", title: "", url: "https://example.test/" },
          ];
        },
      },
    });

    expect(await loadBookmarkBarLinks()).toEqual([
      { id: "10", title: "MDN", url: "https://developer.mozilla.org/" },
      { id: "12", title: "https://example.test/", url: "https://example.test/" },
    ]);
  });

  test("returns empty when getChildren throws", async () => {
    setChrome({
      bookmarks: {
        getChildren: async () => {
          throw new Error("no bar");
        },
      },
    });
    expect(await loadBookmarkBarLinks()).toEqual([]);
  });
});

describe("loadTopSiteLinks", () => {
  test("caps results at the requested limit", async () => {
    setChrome({
      topSites: {
        get: async () =>
          Array.from({ length: 20 }, (_, index) => ({
            title: `Site ${index}`,
            url: `https://example.test/${index}`,
          })),
      },
    });

    const links = await loadTopSiteLinks(3);
    expect(links).toHaveLength(3);
    expect(links[0]).toEqual({
      id: "topsite-0",
      title: "Site 0",
      url: "https://example.test/0",
    });
  });
});
