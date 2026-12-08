import { useCallback } from "react";
import { loadBookmarkBarLinks } from "../lib/chrome-links";
import { PermissionLinksWidget } from "./PermissionLinksWidget";

export function BookmarksWidget() {
  const load = useCallback(() => loadBookmarkBarLinks(), []);

  return (
    <PermissionLinksWidget
      title="Bookmarks"
      permission="bookmarks"
      grantHint="Show links from your bookmark bar. Hot Tab requests access only when you grant it."
      emptyHint="No bookmarks on the bookmark bar yet."
      load={load}
    />
  );
}
