export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_MAX_BYTES = 300 * 1024;
const OG_QUALITIES = [0.84, 0.72, 0.60, 0.48, 0.40] as const;

export type OgResult =
  | { ok: true; blob: Blob; size: number; width: number; height: number }
  | { ok: false; reason: "cors_blocked" | "decode_failed" | "too_large" };
