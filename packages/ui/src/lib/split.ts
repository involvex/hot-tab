import { isChromeExtension } from "./platform";

type TabsWithSplit = typeof chrome.tabs & {
  createSplit?: (tabIds: [number, number]) => Promise<number>;
};

export function supportsSplitView(): boolean {
  if (!isChromeExtension() || typeof chrome === "undefined" || !chrome.tabs) {
    return false;
  }
  return typeof (chrome.tabs as TabsWithSplit).createSplit === "function";
}

export async function openUrlInSplit(url: string): Promise<boolean> {
  if (!supportsSplitView()) return false;

  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!active?.id) return false;

  try {
    await chrome.tabs.create({
      url,
      splitWithTabId: active.id,
      active: true,
    });
    return true;
  } catch (error) {
    console.warn("[Hot Tab] Split view create failed", error);
    return false;
  }
}

/** Pair `sourceTabId` with the current active tab via `createSplit`. */
export async function splitWithActiveTab(sourceTabId: number): Promise<boolean> {
  if (!supportsSplitView()) return false;

  const createSplit = (chrome.tabs as TabsWithSplit).createSplit;
  if (!createSplit) return false;

  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!active?.id || active.id === sourceTabId) return false;

  try {
    await createSplit([sourceTabId, active.id]);
    return true;
  } catch (error) {
    console.warn("[Hot Tab] Split view create failed", error);
    return false;
  }
}
