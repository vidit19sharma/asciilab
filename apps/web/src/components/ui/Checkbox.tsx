import type { JSX } from "react";

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange(checked: boolean): void;
}

export function Checkbox({ label, checked, onChange }: CheckboxProps): JSX.Element {
  return (
    <label className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-text cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="size-3.5 accent-accent"
      />
      {label}
    </label>
  );
}
