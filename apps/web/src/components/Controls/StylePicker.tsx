import { type CellBuffer, type RenderOptions, toHtml, toText } from "@asciilab/engine";
import { Check } from "@phosphor-icons/react";
import { type JSX, type KeyboardEvent, useId, useLayoutEffect, useRef } from "react";
import { useThumbnails } from "../../app/useThumbnails.ts";
import { matchPreset, PRESET_IDS, PRESETS } from "../../state/presets.ts";
import { useAppStore } from "../../state/store.ts";
import { isSimple, sharedSettings } from "../../state/urlState.ts";
import { strings } from "../../strings.ts";
import { stripPreWrapper } from "../OutputPane.tsx";
import { labelClass } from "../ui/Button.tsx";
import { Chip } from "../ui/Chip.tsx";
import { STEP } from "../ui/Segmented.tsx";

const t = strings.simple;

/** One tile's preview: plain text, or the engine's coloured spans (as OutputPane does). */
function Thumb(props: {
  cells: CellBuffer | null;
  colorMode: RenderOptions["colorMode"];
}): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const { cells, colorMode } = props;
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    if (cells === null) el.textContent = "";
    else if (colorMode === "none") el.textContent = toText(cells);
    else el.innerHTML = stripPreWrapper(toHtml(cells, { inline: true, colorMode }));
  }, [cells, colorMode]);
  return (
    <span
      aria-hidden="true"
      data-thumb
      className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-10 bg-bg font-mono text-[6px] leading-[1.2] text-text"
    >
      <span ref={ref} className="whitespace-pre" />
    </span>
  );
}

/** Roving-focus target for `key` from tile `at` of `n`, or null for keys the group ignores. */
function target(key: string, at: number, n: number): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const step = STEP[key];
  return step === undefined ? null : (((at + step) % n) + n) % n;
}

/**
 * Six preset tiles as one radiogroup (spec §4.2, §10). State = `surface-2` wash + check glyph;
 * arrows move and select (wrapping), Home/End jump. No match → nothing checked + "Custom" chip.
 */
export function StylePicker(): JSX.Element {
  const labelId = useId();
  const captionId = useId();
  const settings = useAppStore((s) => s.settings);
  const demoLook = useAppStore((s) => s.demoLook);
  const demoBackground = useAppStore((s) => s.demoBackground);
  const defaultCols = useAppStore((s) => s.defaultCols);
  const setOptions = useAppStore((s) => s.setOptions);
  const tiles = useThumbnails();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const checked = matchPreset(settings.options);
  const proActive =
    checked !== null &&
    !isSimple(sharedSettings({ settings, demoLook, demoBackground }), defaultCols);
  const tabStop = checked === null ? 0 : PRESET_IDS.indexOf(checked);

  const select = (i: number): void => {
    const id = PRESET_IDS[i];
    if (id === undefined) return;
    setOptions(PRESETS[id]);
    refs.current[i]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    const at = refs.current.findIndex((el) => el === e.target);
    const next = target(e.key, at, PRESET_IDS.length);
    if (next === null) return;
    e.preventDefault();
    select(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <span id={labelId} className={labelClass}>
          {t.style}
        </span>
        {checked === null && <Chip>{t.custom}</Chip>}
      </div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={proActive ? captionId : undefined}
        onKeyDown={onKeyDown}
        className="grid grid-cols-3 gap-2"
      >
        {PRESET_IDS.map((id, i) => {
          const on = id === checked;
          return (
            // biome-ignore lint/a11y/useSemanticElements: thumbnail tiles; roving focus + aria-checked give native radio semantics
            <button
              key={id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => select(i)}
              className="flex min-h-[88px] min-w-0 flex-col gap-1.5 rounded-14 p-1.5 text-left transition-[background-color,scale] duration-120 ease-out hover:bg-surface-2/60 active:scale-[.97] aria-checked:bg-surface-2 aria-checked:ring-1 aria-checked:ring-line-strong aria-checked:ring-inset aria-checked:hover:bg-surface-2"
            >
              <Thumb cells={tiles[id]} colorMode={PRESETS[id].colorMode} />
              <span className="flex items-center gap-1 text-caption text-text">
                {t.styles[id]}
                {on && <Check size={14} weight="bold" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </div>
      {proActive && (
        <p id={captionId} className="text-caption text-text-2">
          {t.proActive}
        </p>
      )}
    </div>
  );
}
