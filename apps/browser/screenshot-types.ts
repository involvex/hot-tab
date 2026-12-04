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
