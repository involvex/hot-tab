import type { StitchRequest, StitchResponse } from "./screenshot-types";

const COMMAND_ID = "full-page-screenshot";
const OFFSCREEN_URL = "offscreen.html";
const MAX_SLICES = 40;
const SETTLE_MS = 180;
const BADGE_CLEAR_MS = 4000;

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

let badgeClearTimer: ReturnType<typeof setTimeout> | undefined;

function canCaptureUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      if (parsed.hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore")) {
        return false;
      }
      if (parsed.hostname === "chromewebstore.google.com") {
        return false;
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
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
    reasons: [chrome.offscreen.Reason.BLOBS],
    justification: "Compose full-page screenshot slices into a single PNG",
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function captureFullPage(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || tab.windowId === undefined) {
    await reportCaptureError("No active tab for screenshot");
    return;
  }

  if (!canCaptureUrl(tab.url)) {
    await reportCaptureError(`Cannot capture this page: ${tab.url ?? "(no url)"}`);
    return;
  }

  const tabId = tab.id;
  let metrics: PageMetrics | undefined;

  try {
    metrics = await getPageMetrics(tabId);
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
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
        format: "png",
      });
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

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    await chrome.downloads.download({
      url: dataUrl,
      filename: `hot-tab-screenshot-${stamp}.png`,
      saveAs: true,
    });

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

chrome.runtime.onInstalled.addListener(() => {
  console.info("[Hot Tab] Ready – custom new tab, hotkeys & full-page screenshots.");
});

chrome.commands.onCommand.addListener((command) => {
  if (command === COMMAND_ID) {
    void captureFullPage();
  }
});

chrome.action.onClicked.addListener(() => {
  void captureFullPage();
});
