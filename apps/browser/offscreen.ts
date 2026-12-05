import type {
  ClipboardRequest,
  ClipboardResponse,
  StitchRequest,
  StitchResponse,
} from "./screenshot-types";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load screenshot slice"));
    img.src = src;
  });
}

async function stitch(request: StitchRequest): Promise<string> {
  const dpr = request.devicePixelRatio || 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(request.fullWidth * dpr));
  canvas.height = Math.max(1, Math.round(request.fullHeight * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D unavailable");
  }

  let drawn = 0;
  for (let i = 0; i < request.slices.length; i += 1) {
    const image = await loadImage(request.slices[i]!);
    const remainingCss = request.fullHeight - drawn;
    if (remainingCss <= 0) break;

    const drawCssHeight = Math.min(request.viewportHeight, remainingCss);
    const sourceHeight = Math.round((drawCssHeight / request.viewportHeight) * image.height);
    const destY = Math.round(drawn * dpr);
    const destHeight = Math.round(drawCssHeight * dpr);

    ctx.drawImage(image, 0, 0, image.width, sourceHeight, 0, destY, canvas.width, destHeight);
    drawn += drawCssHeight;
  }

  return canvas.toDataURL("image/png");
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

async function copyScreenshot(dataUrl: string): Promise<void> {
  const blob = await dataUrlToPngBlob(dataUrl);
  await navigator.clipboard.write([
    new ClipboardItem({
      [blob.type || "image/png"]: blob,
    }),
  ]);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object" || !("type" in message)) {
    return false;
  }

  if (message.type === "STITCH_SCREENSHOT") {
    void (async () => {
      try {
        const dataUrl = await stitch(message as StitchRequest);
        const response: StitchResponse = { ok: true, dataUrl };
        sendResponse(response);
      } catch (error) {
        const response: StitchResponse = {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
        sendResponse(response);
      }
    })();
    return true;
  }

  if (message.type === "COPY_SCREENSHOT_CLIPBOARD") {
    void (async () => {
      try {
        await copyScreenshot((message as ClipboardRequest).dataUrl);
        const response: ClipboardResponse = { ok: true };
        sendResponse(response);
      } catch (error) {
        const response: ClipboardResponse = {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
        sendResponse(response);
      }
    })();
    return true;
  }

  return false;
});
