import { isChromeExtension } from "./platform";

export type OptionalChromePermission = "bookmarks" | "topSites";

export async function hasPermission(name: OptionalChromePermission): Promise<boolean> {
  if (!isChromeExtension() || typeof chrome === "undefined" || !chrome.permissions?.contains) {
    return false;
  }
  try {
    return await chrome.permissions.contains({ permissions: [name] });
  } catch {
    return false;
  }
}

/** Must be called from a user gesture (e.g. Grant button click). */
export async function requestPermission(name: OptionalChromePermission): Promise<boolean> {
  if (!isChromeExtension() || typeof chrome === "undefined" || !chrome.permissions?.request) {
    return false;
  }
  try {
    return await chrome.permissions.request({ permissions: [name] });
  } catch {
    return false;
  }
}
