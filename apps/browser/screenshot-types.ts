export type StitchRequest = {
  type: "STITCH_SCREENSHOT";
  slices: string[];
  fullWidth: number;
  fullHeight: number;
  viewportHeight: number;
  devicePixelRatio: number;
};

export type StitchResponse = {
  ok: boolean;
  dataUrl?: string;
  error?: string;
};

export type ClipboardRequest = {
  type: "COPY_SCREENSHOT_CLIPBOARD";
  dataUrl: string;
};

export type ClipboardResponse = {
  ok: boolean;
  error?: string;
};
