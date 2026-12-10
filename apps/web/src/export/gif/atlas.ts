import type { Atlas } from "./compose.ts";
import type { GifPlan } from "./plan.ts";

/**
 * One `fillText` per distinct glyph, same font and baseline as `rasterizePng`, quantised to coverage
 * levels 0–3. Main thread only: document fonts are invisible to a worker's OffscreenCanvas.
 */
export function buildAtlas(codePoints: Iterable<number>, plan: GifPlan, fontFamily: string): Atlas {
  const { cellW, cellH } = plan;
  const ctx = new OffscreenCanvas(cellW, cellH).getContext("2d", { willReadFrequently: true });
  if (ctx === null) throw new Error("2D canvas unavailable");
  ctx.font = `${plan.fontPx}px ${fontFamily}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#000";
  const atlas = new Map<number, Uint8Array>();
  for (const cp of codePoints) {
    if (cp === 0x20 || atlas.has(cp)) continue;
    ctx.clearRect(0, 0, cellW, cellH);
    ctx.fillText(String.fromCodePoint(cp), 0, 0, cellW);
    const { data } = ctx.getImageData(0, 0, cellW, cellH);
    const mask = new Uint8Array(cellW * cellH);
    for (let p = 0; p < mask.length; p++) mask[p] = Math.round(((data[p * 4 + 3] ?? 0) / 255) * 3);
    atlas.set(cp, mask);
  }
  return atlas;
}
