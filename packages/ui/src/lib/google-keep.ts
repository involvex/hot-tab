import { isChromeExtension } from "./platform";
import { openUrlInSplit, supportsSplitView } from "./split";

export const GOOGLE_KEEP_URL = "https://keep.google.com/";

export type OpenGoogleKeepMode = "tab" | "split";

/** Open Keep in a new tab, or Chrome split when available. No iframe / API. */
export async function openGoogleKeep(mode: OpenGoogleKeepMode = "tab"): Promise<boolean> {
  if (mode === "split" && supportsSplitView()) {
    const opened = await openUrlInSplit(GOOGLE_KEEP_URL);
    if (opened) return true;
  }

  if (isChromeExtension() && typeof chrome !== "undefined" && chrome.tabs?.create) {
    try {
      await chrome.tabs.create({ url: GOOGLE_KEEP_URL, active: true });
      return true;
    } catch (error) {
      console.warn("[Hot Tab] Open Google Keep failed", error);
    }
  }

  window.open(GOOGLE_KEEP_URL, "_blank", "noopener,noreferrer");
  return true;
}
