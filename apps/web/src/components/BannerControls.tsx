import { FONT_NAMES } from "@asciilab/engine";
import { type JSX, type ReactNode, useId } from "react";
import { fontPreview } from "../lib/figlet.ts";
import { type BannerSettings, DEFAULT_SETTINGS, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";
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

/** Same chrome as the image inspector's `Section`, minus collapse/reset (the banner has three short groups). */
function Group(props: { title: ReactNode; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-4 border-t border-line px-4 pt-3 pb-5">
      <h3 className="flex h-9 items-center text-label font-semibold text-text">{props.title}</h3>
      {props.children}
    </div>
  );
}

export function BannerControls(): JSX.Element {
  const banner = useAppStore((s) => s.settings.banner);
  const setSettings = useAppStore((s) => s.setSettings);
  const textId = useId();
  const hintId = useId();
  const set = (patch: Partial<BannerSettings>): void =>
    setSettings({ banner: { ...banner, ...patch } });
  const lines = banner.text.split("\n").length;
  return (
    <aside
      aria-label="Banner controls"
      className="self-start overflow-hidden rounded-14 border border-line bg-surface shadow-hairline"
    >
      <div className="flex h-14 items-center justify-between pr-2.5 pl-4">
        <h2 className="text-h3">{t.heading}</h2>
        <Button
          variant="ghost"
          onClick={() => setSettings({ banner: { ...DEFAULT_SETTINGS.banner } })}
        >
          {t.reset}
        </Button>
      </div>
      <Group title={<label htmlFor={textId}>{t.text}</label>}>
        <div className="flex flex-col gap-2">
          <textarea
            id={textId}
            aria-describedby={hintId}
            rows={Math.min(6, Math.max(2, lines))}
            maxLength={TEXT_MAX}
            value={banner.text}
            spellCheck={false}
            onChange={(e) => set({ text: e.currentTarget.value })}
            className="field-sizing-content max-h-[calc(6lh+1.25rem)] min-h-[calc(2lh+1.25rem)] resize-none rounded-10 border border-line-strong bg-surface-2 px-3 py-2.5 font-sans text-body text-text shadow-hairline transition-[border-color] duration-120 ease-out placeholder:text-text-3 hover:border-control focus-visible:border-control"
          />
          <p id={hintId} className="text-caption text-text-2">
            {t.textHint}
          </p>
        </div>
      </Group>
      <Group title={t.font}>
        <Select
          label={t.font}
          hideLabel
          value={banner.font}
          options={FONT_OPTIONS}
          onChange={(font) => set({ font })}
        />
        <pre
          role="img"
          aria-label={t.fontPreview(banner.font)}
          className="vignette overflow-x-auto rounded-10 px-3 py-2.5 text-readout leading-[1.15] text-text"
        >
          {fontPreview(banner.font).join("\n")}
        </pre>
      </Group>
      <Group title={t.layout}>
        <Segmented
          label={t.layout}
          hideLabel
          value={banner.layout}
          options={LAYOUTS}
          onChange={(layout) => set({ layout })}
        />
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
      </Group>
    </aside>
  );
}
