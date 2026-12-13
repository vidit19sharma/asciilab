import type { CellBuffer } from "@asciilab/engine";
import { Check } from "@phosphor-icons/react";
import { type JSX, type KeyboardEvent, useRef } from "react";
import { ANIMATION_IDS, type AnimationId, type Availability } from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import type { Inks } from "../export/gif/palette.ts";
import { GifPreview } from "./GifPreview.tsx";
import { STEP } from "./ui/Segmented.tsx";

/** Each tile's still: the frame that shows what its animation does (spec §5). */
const STILL: Readonly<Record<AnimationId, number>> = {
  develop: 8,
  shimmer: 3, // variant 1
  scanline: 18,
  typewriter: 12,
  glow: 12,
};
const GROUP = {
  list: "flex flex-col gap-1",
  strip:
    "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6",
} as const;
const ROW = {
  list: "flex w-full min-w-0 items-center gap-3 p-1 pr-3",
  strip: "flex w-[148px] flex-none snap-start flex-col items-stretch gap-2 p-1.5 pb-2.5",
} as const;
const TILE = { list: "h-12 w-16", strip: "h-14 w-full" } as const;
const ROW_BASE = "rounded-14 text-left transition-[background-color,scale] duration-120 ease-out";
const ROW_ON =
  "hover:bg-surface-2/60 active:scale-[.97] aria-checked:bg-surface-2 aria-checked:ring-1 aria-checked:ring-line-strong aria-checked:ring-inset aria-checked:hover:bg-surface-2";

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
  /** The current cells at tile size (`previewCells`); null before a render. */
  preview: CellBuffer | null;
  /** Shimmer's seed renders at tile size; its tile shows the plain art until they arrive. */
  variants: readonly CellBuffer[] | null;
  /** The export's plate, ink and accent, so each tile looks like its GIF. */
  inks: Inks;
  /** Colour render: tiles draw each glyph in its cell fg. */
  colour: boolean;
  /** ≥ lg a vertical list in the panel; below, a horizontal snap strip. */
  layout: "list" | "strip";
  /** No art: every option is disabled. */
  disabled: boolean;
}

/**
 * The five animations as one radiogroup: still tile + name + one line (or why it is unavailable).
 * Roving focus; arrows select and skip unavailable options. Tiles never animate.
 */
export function GifChooser(props: GifChooserProps): JSX.Element {
  const refs = useRef(new Map<AnimationId, HTMLButtonElement>());
  const strip = props.layout === "strip";
  const avail = (id: AnimationId): Availability =>
    props.disabled ? { ok: false, reason: "source" } : props.availability(id);
  const usable = ANIMATION_IDS.filter((id) => avail(id).ok);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const to = target(e.key, usable.indexOf(props.value), usable.length);
    const id = to === null ? undefined : usable[to];
    if (id === undefined) return;
    e.preventDefault();
    props.onChange(id);
    refs.current.get(id)?.focus();
  }

  const check = (checked: boolean, where: string): JSX.Element => (
    <Check
      size={strip ? 14 : 16}
      weight="bold"
      aria-hidden="true"
      className={`${where} ${checked ? "" : "invisible"}`}
    />
  );

  return (
    <div
      role="radiogroup"
      aria-label={gifCopy.animation}
      onKeyDown={onKeyDown}
      className={GROUP[props.layout]}
    >
      {ANIMATION_IDS.map((id) => {
        const av = avail(id);
        const copy = gifCopy.animations[id];
        const checked = id === props.value;
        // No art: the plain body (nothing to fix per option); otherwise the reason, if any.
        const line = av.ok || props.disabled ? copy.body : gifCopy.reasons[av.reason];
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
            className={`${ROW[props.layout]} ${ROW_BASE} ${av.ok ? ROW_ON : "cursor-not-allowed"}`}
            onClick={() => {
              if (av.ok) props.onChange(id);
            }}
          >
            <GifPreview
              cells={props.preview}
              variants={props.variants}
              id={id}
              tick={STILL[id]}
              inks={av.ok ? props.inks : null}
              colour={props.colour}
              className={TILE[props.layout]}
            />
            <span className={`flex min-w-0 flex-1 flex-col gap-0.5 ${strip ? "px-1" : ""}`}>
              <span
                id={`gif-name-${id}`}
                data-name
                className={`text-label ${av.ok ? "text-text" : "text-text-3"}`}
              >
                {copy.name}
                {strip && check(checked, "ml-1.5 inline-block align-[-2px]")}
              </span>
              <span
                id={`gif-desc-${id}`}
                className={`text-caption ${av.ok ? "text-text-2" : "text-text-3"} ${strip ? "line-clamp-2" : ""}`}
              >
                {line}
              </span>
            </span>
            {!strip && check(checked, "shrink-0")}
          </button>
        );
      })}
    </div>
  );
}
