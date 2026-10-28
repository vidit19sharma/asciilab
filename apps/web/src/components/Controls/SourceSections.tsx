import { MODES, type RampPreset } from "@asciilab/engine";
import { type JSX, useId, useState } from "react";
import { appStore, type FontChoice, useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { labelClass } from "../ui/Button.tsx";
import { Checkbox } from "../ui/Checkbox.tsx";
import { Section } from "../ui/Section.tsx";
import { Segmented } from "../ui/Segmented.tsx";
import { Select } from "../ui/Select.tsx";
import { Slider } from "../ui/Slider.tsx";

const t = strings.controls;
const MODE_OPTIONS = MODES.map((m) => ({ value: m, label: t.modes[m] }));
const FONT_CHOICES = ["jetbrains", "system", "courier"] as const satisfies readonly FontChoice[];
const RAMP_CHOICES = [
  "standard",
  "long70",
  "blocks",
  "minimal",
  "binary",
  "custom",
] as const satisfies readonly (RampPreset | "custom")[];
const FONT_OPTIONS = FONT_CHOICES.map((f) => ({ value: f, label: t.fonts[f] }));
const RAMP_OPTIONS = RAMP_CHOICES.map((r) => ({
  value: r,
  label: t.ramps[r],
}));

const int = (v: number): string => String(Math.round(v));

export function ModeSection(): JSX.Element {
  const mode = useAppStore((s) => s.settings.options.mode);
  const setOptions = useAppStore((s) => s.setOptions);
  return (
    <Section name="mode" title={t.sections.mode}>
      <Segmented
        label={t.sections.mode}
        hideLabel
        value={mode}
        options={MODE_OPTIONS}
        onChange={(m) => setOptions({ mode: m })}
      />
    </Section>
  );
}

export function SizeSection(): JSX.Element {
  const cols = useAppStore((s) => s.settings.options.cols);
  const cellAspect = useAppStore((s) => s.settings.options.cellAspect);
  const aspectAuto = useAppStore((s) => s.settings.aspectAuto);
  const font = useAppStore((s) => s.settings.font);
  const setOptions = useAppStore((s) => s.setOptions);
  const setSettings = useAppStore((s) => s.setSettings);
  return (
    <Section name="size" title={t.sections.size}>
      <Slider
        label={t.columns}
        value={cols}
        min={8}
        max={400}
        step={1}
        format={int}
        onChange={(v) => setOptions({ cols: v })}
      />
      <Checkbox
        label={t.aspectAuto}
        checked={aspectAuto}
        onChange={(v) => setSettings({ aspectAuto: v })}
      />
      {!aspectAuto && (
        <Slider
          label={t.cellAspect}
          value={cellAspect}
          min={0.3}
          max={0.8}
          step={0.01}
          onChange={(v) => setOptions({ cellAspect: v })}
        />
      )}
      <Select
        label={t.font}
        value={font}
        options={FONT_OPTIONS}
        onChange={(f) => setSettings({ font: f })}
      />
    </Section>
  );
}

/** ≥ 2 distinct code points, ≤ 256 total (the URL codec's bounds). */
const isValidRamp = (s: string): boolean => new Set(s).size >= 2 && [...s].length <= 256;

function CustomRamp(): JSX.Element {
  const ramp = useAppStore((s) => s.settings.options.ramp);
  const [draft, setDraft] = useState(ramp);
  const id = useId();
  const valid = isValidRamp(draft);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={labelClass}>
        {t.customRamp}
      </label>
      <input
        id={id}
        type="text"
        value={draft}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : `${id}-err`}
        onChange={(e) => {
          const v = e.currentTarget.value;
          setDraft(v);
          if (!isValidRamp(v)) return;
          const { settings, setSettings } = appStore.getState();
          setSettings({ rampPreset: "custom", options: { ...settings.options, ramp: v } });
        }}
        className="h-11 rounded-10 border border-control bg-bg px-3 font-mono text-[13px] whitespace-pre text-text transition-[border-color] duration-120 ease-out hover:border-text-2 aria-invalid:border-danger"
      />
      {!valid && (
        <p id={`${id}-err`} className="text-caption text-danger">
          {t.customRampInvalid}
        </p>
      )}
    </div>
  );
}

export function CharactersSection(): JSX.Element {
  const preset = useAppStore((s) => s.settings.rampPreset);
  const calibrate = useAppStore((s) => s.settings.calibrate);
  const setSettings = useAppStore((s) => s.setSettings);
  return (
    <Section name="characters" title={t.sections.characters}>
      <Select
        label={t.rampPreset}
        value={preset}
        options={RAMP_OPTIONS}
        onChange={(r) => setSettings({ rampPreset: r })}
      />
      {preset === "custom" && <CustomRamp />}
      <Checkbox
        label={t.calibrate}
        checked={calibrate}
        onChange={(v) => setSettings({ calibrate: v })}
      />
    </Section>
  );
}
