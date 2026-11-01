import { type JSX, type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { labelClass } from "./Button.tsx";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Why the option is disabled (shown as a tooltip). */
  title?: string;
}

export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange(value: T): void;
  /** Name the group with aria-label only, for when the section title already says it. */
  hideLabel?: boolean;
}

export const STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

interface Box {
  readonly x: number;
  readonly w: number;
}

/** A radio group of buttons with roving focus: arrows move and select, skipping disabled. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: SegmentedProps<T>): JSX.Element {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [box, setBox] = useState<Box | null>(null);
  const current = options.findIndex((o) => o.value === value);
  // Roving tabindex: exactly one enabled option is tabbable, even if the value is disabled.
  const tabStop =
    current !== -1 && options[current]?.disabled !== true
      ? current
      : options.findIndex((o) => o.disabled !== true);

  // The active pill slides between segments; measure the checked button on change and resize.
  useLayoutEffect(() => {
    const measure = (): void => {
      const el = refs.current[current];
      setBox(el === undefined || el === null ? null : { x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    const root = group.current;
    if (root === null) return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [current]);

  const onKeyDown = (e: KeyboardEvent): void => {
    const step = STEP[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const n = options.length;
    for (let i = 1; i < n; i++) {
      const idx = (((current + step * i) % n) + n) % n;
      const next = options[idx];
      if (next !== undefined && next.disabled !== true) {
        onChange(next.value);
        refs.current[idx]?.focus();
        return;
      }
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {!hideLabel && (
        <span id={id} className={labelClass}>
          {label}
        </span>
      )}
      <div
        ref={group}
        role="radiogroup"
        {...(hideLabel ? { "aria-label": label } : { "aria-labelledby": id })}
        onKeyDown={onKeyDown}
        className="relative flex h-11 rounded-full border border-line bg-surface-2 p-1"
      >
        {box !== null && (
          <span
            aria-hidden="true"
            className="absolute top-1 bottom-1 left-0 rounded-full bg-accent-soft shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_35%,transparent)] transition-transform duration-180 ease-out"
            style={{ width: box.w, transform: `translateX(${box.x}px)` }}
          />
        )}
        {options.map((o, i) => {
          const checked = o.value === value;
          return (
            // biome-ignore lint/a11y/useSemanticElements: styled segmented buttons; roving focus + aria-checked give native radio semantics
            <button
              key={o.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              disabled={o.disabled}
              title={o.title}
              tabIndex={i === tabStop ? 0 : -1}
              onClick={() => onChange(o.value)}
              className="relative min-w-0 flex-1 truncate rounded-full px-2 pointer-coarse:-my-[5px] text-label text-text-2 transition-[color,scale] duration-120 ease-out hover:text-text active:scale-[.97] aria-checked:text-text disabled:text-text-3 disabled:hover:text-text-3"
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
