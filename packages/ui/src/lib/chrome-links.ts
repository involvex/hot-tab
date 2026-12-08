export type ChromeLink = {
  id: string;
  title: string;
  url: string;
};

const BOOKMARK_BAR_ID = "1";
const TOP_SITES_LIMIT = 12;

/** Bookmark bar children that have a URL (folders are skipped). */
export async function loadBookmarkBarLinks(): Promise<ChromeLink[]> {
  if (typeof chrome === "undefined" || !chrome.bookmarks?.getChildren) {
    return [];
  }

  try {
    const children = await chrome.bookmarks.getChildren(BOOKMARK_BAR_ID);
    return children
      .filter((node): node is chrome.bookmarks.BookmarkTreeNode & { url: string } =>
        Boolean(node.url),
      )
      .map((node) => ({
        id: node.id,
        title: node.title || node.url,
        url: node.url,
      }));
  } catch {
    return [];
  }
}

export async function loadTopSiteLinks(limit = TOP_SITES_LIMIT): Promise<ChromeLink[]> {
  if (typeof chrome === "undefined" || !chrome.topSites?.get) {
    return [];
  }

  try {
    const sites = await chrome.topSites.get();
    return sites.slice(0, limit).map((site, index) => ({
      id: `topsite-${index}`,
      title: site.title || site.url,
      url: site.url,
    }));
  } catch {
    return [];
  }
}
