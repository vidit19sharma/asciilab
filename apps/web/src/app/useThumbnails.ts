import type { CellBuffer, Frame } from "@asciilab/engine";
import { useEffect, useState } from "react";
import { scene } from "../pages/samples.ts";
import { PRESET_IDS, PRESETS, type PresetId, STYLE_KEYS } from "../state/presets.ts";
import { type AppState, appStore, effectiveOptions, useAppStore } from "../state/store.ts";
import { EngineClient } from "../worker/client.ts";
import { getFrame, hasFrame, type RenderClient, useFrameVersion } from "./controller.ts";

export type Thumbnails = Readonly<Record<PresetId, CellBuffer | null>>;

const THUMB_COLS = 24;
const THUMB_EDGE = 128;
const DELAY_MS = 150;
const STYLE_SET: ReadonlySet<string> = new Set(STYLE_KEYS);
const EMPTY: Thumbnails = Object.freeze({
  classic: null,
  detailed: null,
  braille: null,
  blocks: null,
  color: null,
  sketch: null,
});

/** Seam replaced in tests. A dedicated client: the main one is latest-wins and would be superseded. */
export const thumbDeps: { client(): RenderClient } = { client: () => new EngineClient() };

let client: RenderClient | null = null;
/** Frame key the thumbnail client holds; options-only requests after that. */
let sentFrame: string | null = null;
/** One batch: `${frameKey}:${base}` → finished tiles (partial batches resume). */
let cache: { key: string; tiles: Partial<Record<PresetId, CellBuffer>> } | null = null;
let sceneFrame: Frame | null = null;

/** Test-only: forget the client, the frame it holds and the cached batch. */
export function resetThumbnails(): void {
  client = null;
  sentFrame = null;
  cache = null;
}

/** Shrink to `longEdge` px on the long side by nearest-pixel sampling; smaller frames pass through. */
export function shrinkFrame(f: Frame, longEdge: number): Frame {
  const scale = longEdge / Math.max(f.width, f.height);
  if (scale >= 1) return f;
  // ponytail: point sampling, area-average if thumbnails alias
  const width = Math.max(1, Math.round(f.width * scale));
  const height = Math.max(1, Math.round(f.height * scale));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(f.height - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x++) {
      const s = (sy * f.width + Math.min(f.width - 1, Math.floor(x / scale))) * 4;
      data.set(f.data.subarray(s, s + 4), (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

/** Idle with a finished render (or no source): any `loading`/`rendering` unsettles (D7). */
const isSettled = (s: AppState): boolean =>
  s.status === "idle" && (s.source === null || s.cells !== null);

/** Tile options minus the style keys (cols fixed): the part of the batch key the store drives. */
const thumbBase = (s: AppState): string =>
  JSON.stringify(
    Object.entries({ ...effectiveOptions(s), cols: THUMB_COLS }).filter(([k]) => !STYLE_SET.has(k)),
  );

const frameKeyOf = (version: number): string => (hasFrame() ? `f${version}` : "scene");

function sourceFrame(): Frame {
  const frame = hasFrame() ? getFrame() : null;
  sceneFrame ??= scene(THUMB_EDGE, 96);
  return shrinkFrame(frame ?? sceneFrame, THUMB_EDGE);
}

interface Batch {
  readonly key: string;
  readonly frameKey: string;
  live(): boolean;
  show(id: PresetId, cells: CellBuffer): void;
}

/** Render the batch's missing tiles one at a time; stop after the current tile once stale. */
async function runBatch(b: Batch): Promise<void> {
  if (cache?.key !== b.key) cache = { key: b.key, tiles: {} };
  const { tiles } = cache;
  for (const id of PRESET_IDS) {
    if (!b.live()) return;
    const done = tiles[id];
    if (done !== undefined) {
      b.show(id, done);
      continue;
    }
    const frame = sentFrame === b.frameKey ? null : sourceFrame();
    sentFrame = b.frameKey;
    const options = { ...effectiveOptions(appStore.getState()), ...PRESETS[id], cols: THUMB_COLS };
    let cells: CellBuffer | null;
    try {
      client ??= thumbDeps.client(); // throws where Worker is missing or blocked (CSP)
      cells = await client.render(frame, options);
    } catch {
      // Decorative output: a failed tile or client stays empty; resend the frame next batch.
      sentFrame = null;
      return;
    }
    if (cells === null) return; // superseded by a newer batch on the same client
    tiles[id] = cells;
    if (b.live()) b.show(id, cells);
  }
}

/** Six preset previews of the current image (scene fallback), rendered off the main client. */
export function useThumbnails(): Thumbnails {
  const settled = useAppStore(isSettled);
  const base = useAppStore(thumbBase);
  const frameVersion = useFrameVersion();
  const [tiles, setTiles] = useState<Thumbnails>(() =>
    cache?.key === `${frameKeyOf(frameVersion)}:${base}` ? { ...EMPTY, ...cache.tiles } : EMPTY,
  );
  useEffect(() => {
    if (!settled) return;
    const frameKey = frameKeyOf(frameVersion);
    let live = true;
    const timer = setTimeout(() => {
      void runBatch({
        key: `${frameKey}:${base}`,
        frameKey,
        live: () => live,
        show: (id, cells) => setTiles((t) => ({ ...t, [id]: cells })),
      });
    }, DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [settled, base, frameVersion]);
  return tiles;
}
