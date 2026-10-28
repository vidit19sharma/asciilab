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
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <span className={labelClass}>{label}</span>
        <span className="text-readout text-text">{format(value)}</span>
      </div>
      <RadixSlider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => {
          if (v !== undefined) onChange(v);
        }}
        className="relative flex h-9 items-center select-none touch-none"
      >
        <RadixSlider.Track className="relative h-1 grow overflow-hidden rounded-full bg-line-strong">
          <RadixSlider.Range className="absolute h-full rounded-full bg-text-2" />
        </RadixSlider.Track>
        <RadixSlider.Thumb
          aria-label={label}
          className="block size-5 rounded-full bg-text shadow-[0_0_0_1px_var(--control),0_1px_3px_rgb(0_0_0/0.3)] transition-transform duration-120 ease-out active:scale-[1.1] cursor-grab active:cursor-grabbing"
        />
      </RadixSlider.Root>
    </div>
  );
}
