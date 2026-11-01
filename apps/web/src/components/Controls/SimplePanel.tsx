import type { JSX } from "react";
import { useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Slider } from "../ui/Slider.tsx";
import { Switch } from "../ui/Switch.tsx";
import { StylePicker } from "./StylePicker.tsx";

const t = strings.simple;

/** Simple inspector: Style, Size, Invert — each an ordinary `settings.options` edit (spec §4). */
export function SimplePanel(): JSX.Element {
  const cols = useAppStore((s) => s.settings.options.cols);
  const invert = useAppStore((s) => s.settings.options.invert);
  const setOptions = useAppStore((s) => s.setOptions);
  return (
    <div className="flex flex-col gap-4 border-t border-line px-3 pt-3 pb-4">
      <StylePicker />
      <Slider
        label={t.size}
        value={cols}
        min={8}
        max={400}
        step={1}
        format={t.sizeValue}
        onChange={(v) => setOptions({ cols: v })}
      />
      <Switch label={t.invert} checked={invert} onChange={(v) => setOptions({ invert: v })} />
    </div>
  );
}
