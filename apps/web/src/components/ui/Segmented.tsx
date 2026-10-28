import { type JSX, type KeyboardEvent, useId, useRef } from "react";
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

const STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** A radio group of buttons with roving focus: arrows move and select, skipping disabled. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: SegmentedProps<T>): JSX.Element {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = options.findIndex((o) => o.value === value);
  // Roving tabindex: exactly one enabled option is tabbable, even if the value is disabled.
  const tabStop =
    current !== -1 && options[current]?.disabled !== true
      ? current
      : options.findIndex((o) => o.disabled !== true);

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
        role="radiogroup"
        {...(hideLabel ? { "aria-label": label } : { "aria-labelledby": id })}
        onKeyDown={onKeyDown}
        className="flex rounded-sm border border-line"
      >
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
              className="flex-1 min-w-0 h-8 px-1 font-mono text-[11px] uppercase tracking-[0.08em] text-muted border-l border-line first:border-l-0 hover:text-text aria-checked:bg-line aria-checked:text-accent disabled:opacity-40 disabled:hover:text-muted"
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
