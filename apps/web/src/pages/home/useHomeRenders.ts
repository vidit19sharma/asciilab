import { type Frame, type RenderOptions, toText } from "@asciilab/engine";
import { type RefObject, useEffect, useState } from "react";
import type { RenderClient } from "../../app/controller.ts";
import { type DemoPick, pickDemo, sessionStore } from "../../app/demoPick.ts";
import { ImageSource } from "../../sources/ImageSource.ts";
import { EngineClient } from "../../worker/client.ts";
import { HOME_MODES, type HomeMode, heroOptions } from "./modes.ts";

/** The home page's own client: the converter's is latest-wins and belongs to `/convert` (D2). */
export type HomeClient = RenderClient & { dispose(): void };

export interface HomeRenders {
  /** `/demo/${pick}.png`, fixed for the mount. */
  readonly src: string;
  /** naturalWidth / naturalHeight once decoded. */
  readonly aspect: number | null;
  readonly hero: string | null;
  readonly modes: Readonly<Partial<Record<HomeMode, string>>>;
}

type Key = HomeMode | "hero";
const DELAY_MS = 150;
/** WebKit under load can hand back a decoded `<img>` as all-transparent pixels; it fills in soon. */
const BLANK_RETRY_MS = 120;
const BLANK_RETRIES = 2;

const painted = (frame: Frame): boolean => {
  for (let i = 3; i < frame.data.length; i += 4) if (frame.data[i] !== 0) return true;
  return false;
};

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Seams replaced in tests (happy-dom has no worker or image decode). */
export const homeDeps: {
  client(): HomeClient;
  pick(): DemoPick;
  frame(img: HTMLImageElement): Promise<Frame>;
  wide(): boolean;
  wait(ms: number): Promise<void>;
} = {
  client: () => new EngineClient(),
  pick: () => pickDemo(window.location.search, sessionStore(), Math.random),
  frame: async (img) => {
    await img.decode();
    await nextFrame(); // the image has painted before any engine work (§5.6)
    const source = await ImageSource.fromImage(img, "demo");
    const frame = source.current();
    source.dispose(); // revokes the unused thumbnail URL; the frame stays valid
    return frame;
  },
  wide: () => window.matchMedia("(min-width: 768px)").matches,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** `toText` per key for this page load: survives navigating away and back (§6.3, D5). */
const cache = new Map<Key, string>();
let cacheSrc: string | null = null;
let cacheAspect: number | null = null;

/** Test-only: forget every cached render. */
export function resetHomeRenders(): void {
  cache.clear();
  cacheSrc = null;
  cacheAspect = null;
}

function snapshot(): Pick<HomeRenders, "hero" | "modes"> {
  const modes: Partial<Record<HomeMode, string>> = {};
  for (const { id } of HOME_MODES) {
    const text = cache.get(id);
    if (text !== undefined) modes[id] = text;
  }
  return { hero: cache.get("hero") ?? null, modes };
}

const optionsFor = (key: Key, heroCols: number): RenderOptions | undefined =>
  key === "hero" ? heroOptions(heroCols) : HOME_MODES.find((m) => m.id === key)?.options;

/** Hero first (it sends the frame), then the strip tiles in order (§6.3). */
const ORDER: readonly Key[] = ["hero", ...HOME_MODES.map((m) => m.id)];

/** `img` is the hero `<img>`; engine work starts only after `homeDeps.frame` resolves (§5.6). */
export function useHomeRenders(img: RefObject<HTMLImageElement | null>): HomeRenders {
  const [src] = useState(() => {
    const next = `/demo/${homeDeps.pick()}.png`;
    if (next !== cacheSrc) resetHomeRenders();
    cacheSrc = next;
    return next;
  });
  const [aspect, setAspect] = useState(cacheAspect);
  const [texts, setTexts] = useState(snapshot);

  useEffect(() => {
    const el = img.current;
    const next = (): Key | undefined => ORDER.find((k) => !cache.has(k));
    if (el === null || next() === undefined) return;
    let live = true;
    let client: HomeClient | null = null;
    const run = async (): Promise<void> => {
      let frame = await homeDeps.frame(el);
      for (let n = 0; live && n < BLANK_RETRIES && !painted(frame); n++) {
        await homeDeps.wait(BLANK_RETRY_MS);
        if (live) frame = await homeDeps.frame(el);
      }
      if (!live || !painted(frame)) return; // still blank: keep the image, like any failure
      cacheAspect = frame.width / frame.height;
      setAspect(cacheAspect);
      const c = homeDeps.client(); // throws where Worker is missing or blocked
      client = c;
      const heroCols = homeDeps.wide() ? 96 : 48; // read once; resizes rescale glyphs only
      let sent = false;
      while (live) {
        if (sent) await homeDeps.wait(DELAY_MS);
        const key = live ? next() : undefined;
        const options = key === undefined ? undefined : optionsFor(key, heroCols);
        if (key === undefined || options === undefined) return;
        const cells = await c.render(sent ? null : frame, options); // the worker keeps the frame
        sent = true;
        if (cells === null || !live) return;
        cache.set(key, toText(cells, { keepTrailing: true }));
        setTexts(snapshot());
      }
    };
    // Decorative output (§5.6): on any failure the image stays and every tile keeps its dimmed image.
    run().catch(() => undefined);
    return () => {
      live = false;
      client?.dispose();
    };
  }, [img]);

  return { src, aspect, ...texts };
}
