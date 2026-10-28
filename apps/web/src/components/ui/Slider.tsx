import * as RadixSlider from "@radix-ui/react-slider";
import type { JSX } from "react";
import { labelClass } from "./Button.tsx";

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange(value: number): void;
  format?: (value: number) => string;
}

const twoDp = (v: number): string => v.toFixed(2);

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = twoDp,
}: SliderProps): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className={labelClass}>{label}</span>
        <span className="font-mono text-xs tabular-nums text-text">{format(value)}</span>
      </div>
      <RadixSlider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => {
          if (v !== undefined) onChange(v);
        }}
        className="relative flex items-center h-4 select-none touch-none"
      >
        <RadixSlider.Track className="relative grow h-px bg-line-strong">
          <RadixSlider.Range className="absolute h-full bg-text" />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          aria-label={label}
          className="block size-3 rounded-sm border border-line-strong bg-surface hover:border-text"
        />
      </RadixSlider.Root>
    </div>
  );
}
