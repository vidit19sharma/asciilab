/** Preview zoom: fit the stage, or a percentage of the 100 % (export) size. Session-only, never in the URL. */
export type Zoom = "fit" | number;

export const ZOOM_KEY = "asciilab.zoom";

export function readZoom(): Zoom {
  try {
    const n = Number(sessionStorage.getItem(ZOOM_KEY));
    return Number.isFinite(n) && n >= 25 && n <= 400 ? n : "fit";
  } catch {
    return "fit";
  }
}

export function writeZoom(zoom: Zoom): void {
  try {
    sessionStorage.setItem(ZOOM_KEY, String(zoom));
  } catch {
    // storage unavailable: the zoom lives for this page only
  }
}
