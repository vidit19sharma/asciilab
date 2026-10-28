import {
  BACKGROUNDS,
  BLOCK_SETS,
  COLOR_DEPTHS,
  COLOR_MODES,
  DITHERS,
  type RenderOptions,
} from "@asciilab/engine";
import { type JSX, useId } from "react";
import { useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Checkbox } from "../ui/Checkbox.tsx";
import { Section } from "../ui/Section.tsx";
import { Segmented } from "../ui/Segmented.tsx";
import { Select } from "../ui/Select.tsx";
import { Slider } from "../ui/Slider.tsx";

const t = strings.controls;
type Depth = RenderOptions["colorDepth"];
const depthKey = (d: Depth): `${Depth}` => `${d}`;

const BACKGROUND_OPTIONS = BACKGROUNDS.map((b) => ({ value: b, label: t.backgrounds[b] }));
const DITHER_OPTIONS = DITHERS.map((d) => ({ value: d, label: t.dithers[d] }));
const DEPTH_OPTIONS = COLOR_DEPTHS.map((d) => ({ value: depthKey(d), label: t.depths[d] }));
const BLOCK_OPTIONS = BLOCK_SETS.map((b) => ({ value: b, label: t.blockSets[b] }));

export function ToneSection(): JSX.Element {
  const invert = useAppStore((s) => s.settings.options.invert);
  const brightness = useAppStore((s) => s.settings.options.brightness);
  const contrast = useAppStore((s) => s.settings.options.contrast);
  const gamma = useAppStore((s) => s.settings.options.gamma);
  const background = useAppStore((s) => s.settings.options.background);
  const setOptions = useAppStore((s) => s.setOptions);
  return (
    <Section name="tone" title={t.sections.tone}>
      <Checkbox label={t.invert} checked={invert} onChange={(v) => setOptions({ invert: v })} />
      <Slider
        label={t.brightness}
        value={brightness}
        min={-1}
        max={1}
        step={0.01}
        onChange={(v) => setOptions({ brightness: v })}
      />
      <Slider
        label={t.contrast}
        value={contrast}
        min={-1}
        max={1}
        step={0.01}
        onChange={(v) => setOptions({ contrast: v })}
      />
      <Slider
        label={t.gamma}
        value={gamma}
        min={0.2}
        max={5}
        step={0.01}
        onChange={(v) => setOptions({ gamma: v })}
      />
      <Segmented
        label={t.background}
        value={background}
        options={BACKGROUND_OPTIONS}
        onChange={(v) => setOptions({ background: v })}
      />
    </Section>
  );
}

export function DitherSection(): JSX.Element {
  const mode = useAppStore((s) => s.settings.options.mode);
  const dither = useAppStore((s) => s.settings.options.dither);
  const strength = useAppStore((s) => s.settings.options.ditherStrength);
  const setOptions = useAppStore((s) => s.setOptions);
  const hintId = useId();
  // 1-bit modes render flat mid-tones blank without a dither; point the user at one.
  const hinted = (mode === "braille" || mode === "blocks") && dither === "none";
  return (
    <Section name="dither" title={t.sections.dither}>
      <Select
        label={t.dither}
        hideLabel
        value={dither}
        options={DITHER_OPTIONS}
        onChange={(v) => setOptions({ dither: v })}
        describedBy={hinted ? hintId : undefined}
      />
      {hinted && (
        <p id={hintId} className="text-xs text-muted">
          {t.ditherHint}
        </p>
      )}
      {dither !== "none" && (
        <Slider
          label={t.ditherStrength}
          value={strength}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => setOptions({ ditherStrength: v })}
        />
      )}
    </Section>
  );
}

export function ColorSection(): JSX.Element {
  const mode = useAppStore((s) => s.settings.options.mode);
  const colorMode = useAppStore((s) => s.settings.options.colorMode);
  const depth = useAppStore((s) => s.settings.options.colorDepth);
  const setOptions = useAppStore((s) => s.setOptions);
  const glyphOnly = mode === "tone" || mode === "edge";
  const colorOptions = COLOR_MODES.map((c) =>
    c === "fg+bg" && glyphOnly
      ? { value: c, label: t.colorModes[c], disabled: true, title: t.fgBgUnavailable }
      : { value: c, label: t.colorModes[c] },
  );
  return (
    <Section name="color" title={t.sections.color}>
      <Segmented
        label={t.colorMode}
        hideLabel
        value={glyphOnly && colorMode === "fg+bg" ? "fg" : colorMode}
        options={colorOptions}
        onChange={(v) => setOptions({ colorMode: v })}
      />
      <Select
        label={t.colorDepth}
        value={depthKey(depth)}
        options={DEPTH_OPTIONS}
        onChange={(v) => {
          const hit = COLOR_DEPTHS.find((d) => depthKey(d) === v);
          if (hit !== undefined) setOptions({ colorDepth: hit });
        }}
      />
    </Section>
  );
}

export function ModeSpecificSection(): JSX.Element | null {
  const mode = useAppStore((s) => s.settings.options.mode);
  const edgeThreshold = useAppStore((s) => s.settings.options.edgeThreshold);
  const edgeBlend = useAppStore((s) => s.settings.options.edgeBlend);
  const blockSet = useAppStore((s) => s.settings.options.blockSet);
  const workFactor = useAppStore((s) => s.settings.options.workFactor);
  const setOptions = useAppStore((s) => s.setOptions);
  switch (mode) {
    case "tone":
    case "braille":
      return null;
    case "edge":
      return (
        <Section name="modeSpecific" title={t.modeSpecific.edge}>
          <Slider
            label={t.edgeThreshold}
            value={edgeThreshold}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setOptions({ edgeThreshold: v })}
          />
          <Slider
            label={t.edgeBlend}
            value={edgeBlend}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setOptions({ edgeBlend: v })}
          />
        </Section>
      );
    case "blocks":
      return (
        <Section name="modeSpecific" title={t.modeSpecific.blocks}>
          <Segmented
            label={t.blockSet}
            value={blockSet}
            options={BLOCK_OPTIONS}
            onChange={(v) => setOptions({ blockSet: v })}
          />
          <p className="font-mono text-[11px] text-muted">{t.sextantHint}</p>
        </Section>
      );
    case "glyph":
      return (
        <Section name="modeSpecific" title={t.modeSpecific.glyph}>
          <Slider
            label={t.workFactor}
            value={workFactor}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setOptions({ workFactor: v })}
          />
        </Section>
      );
    default: {
      const unreachable: never = mode;
      return unreachable;
    }
  }
}
