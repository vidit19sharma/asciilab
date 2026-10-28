import { FONT_NAMES } from "@asciilab/engine";
import { type JSX, useId } from "react";
import { fontPreview } from "../lib/figlet.ts";
import { type BannerSettings, DEFAULT_SETTINGS, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button, labelClass } from "./ui/Button.tsx";
import { Segmented } from "./ui/Segmented.tsx";
import { Select } from "./ui/Select.tsx";
import { Slider } from "./ui/Slider.tsx";

const t = strings.banner;
const TEXT_MAX = 500;

const FONT_OPTIONS = FONT_NAMES.map((name) => ({
  value: name,
  label: name,
  hint: fontPreview(name).find((l) => l.trim() !== "") ?? "",
}));
const LAYOUTS = (["full", "fitted", "smushed"] as const).map((value) => ({
  value,
  label: t.layouts[value],
}));
const ALIGNS = (["left", "center", "right"] as const).map((value) => ({
  value,
  label: t.aligns[value],
}));

export function BannerControls(): JSX.Element {
  const banner = useAppStore((s) => s.settings.banner);
  const setSettings = useAppStore((s) => s.setSettings);
  const textId = useId();
  const hintId = useId();
  const set = (patch: Partial<BannerSettings>): void =>
    setSettings({ banner: { ...banner, ...patch } });
  return (
    <aside aria-label="Banner controls" className="border border-line bg-surface self-start">
      <div className="flex items-center justify-between px-3 py-2">
        <h2 className={`${labelClass} text-text`}>{t.heading}</h2>
        <Button onClick={() => setSettings({ banner: { ...DEFAULT_SETTINGS.banner } })}>
          {t.reset}
        </Button>
      </div>
      <div className="flex flex-col gap-3 px-3 py-3 border-t border-line">
        <label htmlFor={textId} className={labelClass}>
          {t.text}
        </label>
        <textarea
          id={textId}
          aria-describedby={hintId}
          rows={3}
          maxLength={TEXT_MAX}
          value={banner.text}
          spellCheck={false}
          onChange={(e) => set({ text: e.currentTarget.value })}
          className="px-2 py-1 resize-y rounded-sm border border-line bg-bg font-mono text-xs text-text hover:border-line-strong"
        />
        <p id={hintId} className="text-xs text-muted">
          {t.textHint}
        </p>
      </div>
      <div className="flex flex-col gap-3 px-3 py-3 border-t border-line">
        <Select
          label={t.font}
          value={banner.font}
          options={FONT_OPTIONS}
          onChange={(font) => set({ font })}
        />
        <Segmented
          label={t.layout}
          value={banner.layout}
          options={LAYOUTS}
          onChange={(layout) => set({ layout })}
        />
      </div>
      <div className="flex flex-col gap-3 px-3 py-3 border-t border-line">
        <Slider
          label={t.width}
          value={banner.width}
          min={20}
          max={400}
          step={1}
          format={String}
          onChange={(width) => set({ width })}
        />
        <Segmented
          label={t.align}
          value={banner.align}
          options={ALIGNS}
          onChange={(align) => set({ align })}
        />
      </div>
    </aside>
  );
}
