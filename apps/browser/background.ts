import type {
  ClipboardRequest,
  ClipboardResponse,
  StitchRequest,
  StitchResponse,
} from "./screenshot-types";

const COMMAND_ID = "full-page-screenshot";
const OFFSCREEN_URL = "offscreen.html";
const MAX_SLICES = 40;
const SETTLE_MS = 180;
const BADGE_CLEAR_MS = 4000;
const SETTINGS_KEY = "hot-tab.settings";

const MENU = {
  capture: "hot-tab-capture",
  clipboard: "hot-tab-clipboard",
  split: "hot-tab-split",
  settings: "hot-tab-settings",
} as const;

type PageMetrics = {
  scrollWidth: number;
  scrollHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  scrollX: number;
  scrollY: number;
};

type CaptureState = {
  originalScrollY: number;
  fixed: Array<{ el: HTMLElement; visibility: string }>;
  fixedHidden: boolean;
};

type CaptureOptions = {
  forceClipboard?: boolean;
};

let badgeClearTimer: ReturnType<typeof setTimeout> | undefined;
let lastCaptureAt = 0;

function captureIntervalMs(): number {
  const perSecond =
    typeof chrome.tabs.MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND === "number"
      ? chrome.tabs.MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND
      : 2;
  return Math.ceil(1000 / Math.max(1, perSecond));
}

function isBlockedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      if (parsed.hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore")) {
        return true;
      }
      if (parsed.hostname === "chromewebstore.google.com") {
        return true;
      }
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

function supportsSplitView(): boolean {
  return typeof (chrome.tabs as { createSplit?: unknown }).createSplit === "function";
}

async function setCaptureBadge(text: string, color = "#b91c1c"): Promise<void> {
  if (badgeClearTimer) {
    clearTimeout(badgeClearTimer);
    badgeClearTimer = undefined;
  }
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
  if (text) {
    badgeClearTimer = setTimeout(() => {
      void chrome.action.setBadgeText({ text: "" });
      badgeClearTimer = undefined;
    }, BADGE_CLEAR_MS);
  }
}

async function clearCaptureBadge(): Promise<void> {
  if (badgeClearTimer) {
    clearTimeout(badgeClearTimer);
    badgeClearTimer = undefined;
  }
  await chrome.action.setBadgeText({ text: "" });
}

async function reportCaptureError(message: string, detail?: unknown): Promise<void> {
  console.error(`[Hot Tab] ${message}`, detail ?? "");
  await setCaptureBadge("!");
}

async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: [chrome.offscreen.Reason.BLOBS, chrome.offscreen.Reason.CLIPBOARD],
    justification:
      "Compose full-page screenshot slices and optionally copy the PNG to the clipboard",
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function captureVisibleTabThrottled(windowId: number): Promise<string> {
  const minInterval = captureIntervalMs();
  const wait = Math.max(0, lastCaptureAt + minInterval - Date.now());
  if (wait > 0) await delay(wait);

  const attempt = async (): Promise<string> => {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
    lastCaptureAt = Date.now();
    return dataUrl;
  };

  try {
    return await attempt();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND")) {
      await delay(minInterval);
      return attempt();
    }
    throw error;
  }
}

async function getPageMetrics(tabId: number): Promise<PageMetrics> {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const doc = document.documentElement;
      return {
        scrollWidth: Math.max(doc.scrollWidth, document.body?.scrollWidth ?? 0),
        scrollHeight: Math.max(doc.scrollHeight, document.body?.scrollHeight ?? 0),
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
      };
    },
  });

  if (!result) {
    throw new Error("Could not read page metrics");
  }
  return result;
}

async function beginCapture(tabId: number, originalScrollY: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (scrollY: number) => {
      const w = window as Window & { __hotTabCapture?: CaptureState };
      if (!w.__hotTabCapture) {
        w.__hotTabCapture = {
          originalScrollY: scrollY,
          fixed: [],
          fixedHidden: false,
        };
      }
    },
    args: [originalScrollY],
  });
}

async function hideFixedElements(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const w = window as Window & { __hotTabCapture?: CaptureState };
      const state = w.__hotTabCapture;
      if (!state || state.fixedHidden) return;

      const fixed: Array<{ el: HTMLElement; visibility: string }> = [];
      document.querySelectorAll<HTMLElement>("*").forEach((el) => {
        const style = getComputedStyle(el);
        if (style.position === "fixed" || style.position === "sticky") {
          fixed.push({ el, visibility: el.style.visibility });
          el.style.setProperty("visibility", "hidden", "important");
        }
      });
      state.fixed = fixed;
      state.fixedHidden = true;
    },
  });
}

async function scrollToY(tabId: number, y: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (scrollY: number) => {
      window.scrollTo(0, scrollY);
    },
    args: [y],
  });
  await delay(SETTLE_MS);
}

async function restorePage(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const w = window as Window & { __hotTabCapture?: CaptureState };
      const state = w.__hotTabCapture;
      if (!state) return;
      for (const item of state.fixed) {
        item.el.style.visibility = item.visibility;
      }
      window.scrollTo(0, state.originalScrollY);
      delete w.__hotTabCapture;
    },
  });
}

async function stitchSlices(request: StitchRequest): Promise<string> {
  await ensureOffscreenDocument();
  const response = (await chrome.runtime.sendMessage(request)) as StitchResponse;
  if (!response?.ok || !response.dataUrl) {
    throw new Error(response?.error ?? "Screenshot stitch failed");
  }
  return response.dataUrl;
}

async function copyScreenshotToClipboard(dataUrl: string): Promise<boolean> {
  await ensureOffscreenDocument();
  const request: ClipboardRequest = {
    type: "COPY_SCREENSHOT_CLIPBOARD",
    dataUrl,
  };
  const response = (await chrome.runtime.sendMessage(request)) as ClipboardResponse;
  return Boolean(response?.ok);
}

async function shouldCopyToClipboard(forceClipboard?: boolean): Promise<boolean> {
  if (forceClipboard) return true;
  try {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    const settings = stored[SETTINGS_KEY] as
      { screenshot?: { copyToClipboard?: boolean } } | undefined;
    return Boolean(settings?.screenshot?.copyToClipboard);
  } catch {
    return false;
  }
}

async function deliverScreenshot(dataUrl: string, options: CaptureOptions): Promise<void> {
  const preferClipboard = await shouldCopyToClipboard(options.forceClipboard);
  if (preferClipboard) {
    const copied = await copyScreenshotToClipboard(dataUrl);
    if (copied) return;
    await reportCaptureError("Clipboard copy failed; saving a download instead");
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await chrome.downloads.download({
    url: dataUrl,
    filename: `hot-tab-screenshot-${stamp}.png`,
    saveAs: !preferClipboard,
  });
}

async function captureFullPage(options: CaptureOptions = {}): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || tab.windowId === undefined) {
    await reportCaptureError("No active tab for screenshot");
    return;
  }

  if (tab.url && isBlockedUrl(tab.url)) {
    await reportCaptureError(
      "Switch to a normal web page (http/https). Hot Tab cannot capture this tab.",
      tab.url,
    );
    return;
  }

  const tabId = tab.id;

  try {
    let metrics: PageMetrics;
    try {
      metrics = await getPageMetrics(tabId);
    } catch (error) {
      if (!tab.url) {
        await reportCaptureError(
          "Switch to a normal web page before capturing. The new tab and chrome:// pages have no screenshot URL.",
          error instanceof Error ? error.message : error,
        );
        return;
      }
      throw error;
    }

    await beginCapture(tabId, metrics.scrollY);

    const viewportHeight = Math.max(1, Math.floor(metrics.viewportHeight));
    const fullHeight = Math.max(viewportHeight, Math.floor(metrics.scrollHeight));
    const fullWidth = Math.max(1, Math.floor(metrics.viewportWidth));
    const neededSlices = Math.ceil(fullHeight / viewportHeight);
    const sliceCount = Math.min(MAX_SLICES, neededSlices);
    const hitSliceCap = neededSlices > MAX_SLICES;
    const slices: string[] = [];

    for (let i = 0; i < sliceCount; i += 1) {
      if (i === 1) {
        await hideFixedElements(tabId);
      }
      const y = Math.min(i * viewportHeight, Math.max(0, fullHeight - viewportHeight));
      await scrollToY(tabId, y);
      const dataUrl = await captureVisibleTabThrottled(tab.windowId);
      slices.push(dataUrl);
    }

    const capturedHeight = Math.min(fullHeight, sliceCount * viewportHeight);
    const dataUrl = await stitchSlices({
      type: "STITCH_SCREENSHOT",
      slices,
      fullWidth,
      fullHeight: capturedHeight,
      viewportHeight,
      devicePixelRatio: metrics.devicePixelRatio,
    });

    await deliverScreenshot(dataUrl, options);

    if (hitSliceCap) {
      await reportCaptureError(
        `Page taller than ${MAX_SLICES} slices; captured the first ${MAX_SLICES} viewports only`,
      );
    } else {
      await clearCaptureBadge();
    }
  } catch (error) {
    await reportCaptureError(
      "Full-page screenshot failed",
      error instanceof Error ? error.message : error,
    );
  } finally {
    try {
      await restorePage(tabId);
    } catch (restoreError) {
      console.warn("[Hot Tab] Failed to restore page after capture", restoreError);
    }
  }
}

async function openHotTabSettings(): Promise<void> {
  const url = chrome.runtime.getURL("index.html#settings");
  await chrome.tabs.create({ url });
}

async function splitWithNewHotTab(): Promise<void> {
  if (!supportsSplitView()) {
    await reportCaptureError("Split view needs Chrome 155+ (or a matching Edge build)");
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    await reportCaptureError("No active tab to split with");
    return;
  }

  try {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("index.html"),
      splitWithTabId: tab.id,
      active: true,
    });
    await clearCaptureBadge();
  } catch (error) {
    await reportCaptureError(
      "Could not open split view",
      error instanceof Error ? error.message : error,
    );
  }
}

async function rebuildContextMenus(): Promise<void> {
  await chrome.contextMenus.removeAll();

  chrome.contextMenus.create({
    id: MENU.capture,
    title: "Full-page screenshot",
    contexts: ["action"],
  });
  chrome.contextMenus.create({
    id: MENU.clipboard,
    title: "Copy screenshot to clipboard",
    contexts: ["action"],
  });
  if (supportsSplitView()) {
    chrome.contextMenus.create({
      id: MENU.split,
      title: "Split with new Hot Tab",
      contexts: ["action"],
    });
  }
  chrome.contextMenus.create({
    id: MENU.settings,
    title: "Open Hot Tab settings",
    contexts: ["action"],
  });
}

chrome.runtime.onInstalled.addListener(() => {
  console.info("[Hot Tab] Ready – custom new tab, hotkeys & full-page screenshots.");
  void rebuildContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  void rebuildContextMenus();
});

void rebuildContextMenus();

chrome.commands.onCommand.addListener((command) => {
  if (command === COMMAND_ID) {
    void captureFullPage();
  }
});

chrome.action.onClicked.addListener(() => {
  void captureFullPage();
});

chrome.contextMenus.onClicked.addListener((info) => {
  switch (info.menuItemId) {
    case MENU.capture:
      void captureFullPage();
      break;
    case MENU.clipboard:
      void captureFullPage({ forceClipboard: true });
      break;
    case MENU.split:
      void splitWithNewHotTab();
      break;
    case MENU.settings:
      void openHotTabSettings();
      break;
    default:
      break;
  }
});
