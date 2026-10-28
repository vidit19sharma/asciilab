import type { JSX } from "react";

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}

/**
 * A native checkbox drawn as a switch, exposed as `role="switch"` (its checked state maps to
 * aria-checked). The input itself is the track, so clicks, keyboard and form semantics stay native.
 */
export function Switch({ label, checked, onChange }: SwitchProps): JSX.Element {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-label text-text cursor-pointer select-none">
      {label}
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          onChange={(e) => onChange(e.currentTarget.checked)}
          className="peer h-6 w-11 cursor-pointer appearance-none rounded-full bg-line-strong shadow-[inset_0_0_0_1px_var(--control)] transition-[background-color,box-shadow,transform] duration-120 ease-out active:scale-[.97] checked:bg-accent checked:shadow-none"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full bg-text-2 shadow-hairline transition-transform duration-180 ease-out peer-checked:translate-x-5 peer-checked:bg-accent-ink peer-active:scale-[.92]"
        />
      </span>
    </label>
  );
}
