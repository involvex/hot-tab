import { useCallback } from "react";
import { loadTopSiteLinks } from "../lib/chrome-links";
import { PermissionLinksWidget } from "./PermissionLinksWidget";

export function TopSitesWidget() {
  const load = useCallback(() => loadTopSiteLinks(), []);

  return (
    <PermissionLinksWidget
      title="Top sites"
      permission="topSites"
      grantHint="Show your most visited sites. Hot Tab requests access only when you grant it."
      emptyHint="No top sites available yet."
      load={load}
    />
  );
}
