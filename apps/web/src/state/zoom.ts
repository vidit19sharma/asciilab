/** Preview zoom: fit the stage, or a percentage of the 100 % (export) size. Session-only, never in the URL. */
export type Zoom = "fit" | number;

/** Which stage a zoom belongs to: the converter (`image`) or /text (`banner`); each keeps its own. */
export type ZoomVariant = "image" | "banner";

export type Zooms = Record<ZoomVariant, Zoom>;

export const zoomKey = (variant: ZoomVariant): string => `asciilab.zoom.${variant}`;

export function readZoom(variant: ZoomVariant): Zoom {
  try {
    const n = Number(sessionStorage.getItem(zoomKey(variant)));
    return Number.isFinite(n) && n >= 25 && n <= 400 ? n : "fit";
  } catch {
    return "fit";
  }
}

export const readZooms = (): Zooms => ({ image: readZoom("image"), banner: readZoom("banner") });

export function writeZoom(variant: ZoomVariant, zoom: Zoom): void {
  try {
    sessionStorage.setItem(zoomKey(variant), String(zoom));
  } catch {
    // storage unavailable: the zoom lives for this page only
  }
}
