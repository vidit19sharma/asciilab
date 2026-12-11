import type { CellBuffer } from "@asciilab/engine";
import { Check } from "@phosphor-icons/react";
import { type JSX, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "../app/useMediaQuery.ts";
import {
  ANIMATION_IDS,
  ANIMATIONS,
  type AnimationId,
  type Availability,
} from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import type { Inks } from "../export/gif/palette.ts";
import { REDUCED_MOTION } from "../mascot/Mascot.tsx";
import { GifPreview } from "./GifPreview.tsx";
import { STEP } from "./ui/Segmented.tsx";

const FPS = 12;
const ROW =
  "flex w-full min-w-0 items-center gap-3 rounded-14 p-1 pr-3 text-left transition-[background-color,scale] duration-120 ease-out";
const ROW_ON =
  "hover:bg-surface-2/60 active:scale-[.97] aria-checked:bg-surface-2 aria-checked:ring-1 aria-checked:ring-line-strong aria-checked:ring-inset aria-checked:hover:bg-surface-2";

/** One 12 fps counter shared by every tile. */
function useTick(running: boolean): number {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setK((n) => n + 1), 1000 / FPS);
    return () => clearInterval(id);
  }, [running]);
  return k;
}

/** Where `key` moves from `at` among `n` usable options (wrapping); null for keys we ignore. */
function target(key: string, at: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const step = STEP[key];
  return step === undefined ? null : (((at + step) % n) + n) % n;
}

export interface GifChooserProps {
  value: AnimationId;
  onChange(id: AnimationId): void;
  availability(id: AnimationId): Availability;
  /** The current cells at preview size (`previewCells`); null before a render. */
  preview: CellBuffer | null;
  /** Shimmer's seed renders at preview size; its still shows until they arrive. */
  variants: readonly CellBuffer[] | null;
  /** The export's plate, ink and accent, so each tile looks like its GIF. */
  inks: Inks;
  /** Colour render: tiles draw each glyph in its cell fg. */
  colour: boolean;
  running: boolean;
}

/**
 * The five animations as one radiogroup: tile + name + one line (or why it is unavailable).
 * Roving focus; arrows select and skip unavailable options. Tiles tick while `running`;
 * reduced motion, or an unavailable option, holds the middle frame.
 */
export function GifChooser(props: GifChooserProps): JSX.Element {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const k = useTick(props.running && !reduced);
  const refs = useRef(new Map<AnimationId, HTMLButtonElement>());
  const usable = ANIMATION_IDS.filter((id) => props.availability(id).ok);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const to = target(e.key, usable.indexOf(props.value), usable.length);
    const id = to === null ? undefined : usable[to];
    if (id === undefined) return;
    e.preventDefault();
    props.onChange(id);
    refs.current.get(id)?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={gifCopy.animation}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-1"
    >
      {ANIMATION_IDS.map((id) => {
        const av = props.availability(id);
        const copy = gifCopy.animations[id];
        const checked = id === props.value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: styled rows; roving focus + aria-checked give native radio semantics
          <button
            key={id}
            ref={(el) => {
              if (el === null) refs.current.delete(id);
              else refs.current.set(id, el);
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={av.ok ? undefined : true}
            aria-labelledby={`gif-name-${id}`}
            aria-describedby={`gif-desc-${id}`}
            tabIndex={checked ? 0 : -1}
            className={`${ROW} ${av.ok ? ROW_ON : "cursor-not-allowed"}`}
            onClick={() => {
              if (av.ok) props.onChange(id);
            }}
          >
            <GifPreview
              cells={props.preview}
              variants={props.variants}
              id={id}
              tick={reduced || !av.ok ? Math.floor(ANIMATIONS[id].frames / 2) : k}
              inks={av.ok ? props.inks : null}
              colour={props.colour}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                id={`gif-name-${id}`}
                data-name
                className={`text-label ${av.ok ? "text-text" : "text-text-3"}`}
              >
                {copy.name}
              </span>
              <span
                id={`gif-desc-${id}`}
                className={`text-caption ${av.ok ? "text-text-2" : "text-text-3"}`}
              >
                {av.ok ? copy.body : gifCopy.reasons[av.reason]}
              </span>
            </span>
            <Check
              size={16}
              weight="bold"
              aria-hidden="true"
              className={`shrink-0 ${checked ? "" : "invisible"}`}
            />
          </button>
        );
      })}
    </div>
  );
}
