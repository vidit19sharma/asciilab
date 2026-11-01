// apps/web/scripts/gen-mascot.ts
// Glyph mascot frames — spec docs/superpowers/specs/2026-11-01-asciilab-mascot-design.md.
// Port of /tmp/mascot/C/render.mjs, rasterized in plain TS (no canvas dependency in apps/web).
// Run: pnpm -C apps/web gen:mascot   (needs the engine built: pnpm -C packages/engine build)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { type Frame, RAMPS, type RenderOptions, render, toText } from "@asciilab/engine";

export const W = 128;
export const H = 168;
const L = 14;
const R = W - 14;
const TOP = 8;
const HEM = H - 28;
const RAD = (R - L) / 2;
const DOME_Y = TOP + RAD;
const SCALLOP = (R - L) / 3;
const EYE_X: readonly number[] = [W / 2 - 17, W / 2 + 17];
const EYE_Y = 58;
const EYE_RX = 4.5;
const EYE_RY = 12;
/** Radial glow centred on the belly (candidate 1: cy 0.52), rim floor 0.18. */
const GLOW_CY = H * 0.52;
const GLOW_R0 = 2;
const GLOW_R1 = 84;
const FLOOR = Math.round(255 * 0.18);
/** 4×4 subsamples per pixel stand in for canvas antialiasing. */
const SS = 4;
const SLIT_H = 6;
const SQUINT_W = 6;

export type Eyes = "open" | "closed" | "squint" | "slit";
export interface Pose {
  readonly eyes: Eyes;
  /** Horizontal eye offset in px (glance). */
  readonly eyeShift: number;
  /** Vertical scale about the bottom edge (error deflates to 0.9). */
  readonly squash: number;
}
export const BASE_POSE: Pose = Object.freeze({ eyes: "open", eyeShift: 0, squash: 1 });

const quad = (t: number, a: number, b: number, c: number): number =>
  (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

/** Hem edge at x: 3 scallops of two quadratics each; their control x sits mid-span, so x is linear in t. */
function hemY(x: number): number {
  const half = SCALLOP / 2;
  const s = (R - x) % SCALLOP;
  return s < half
    ? quad(s / half, HEM, HEM + 30, HEM + 8)
    : quad((s - half) / half, HEM + 8, HEM - 12, HEM);
}

function inGhost(x: number, y: number): boolean {
  if (x < L || x > R || y < TOP) return false;
  if (y < DOME_Y) return (x - W / 2) ** 2 + (y - DOME_Y) ** 2 <= RAD * RAD;
  return y <= hemY(x);
}

/** Distance from (px, py) to the segment a→b. */
function segDist(
  px: number,
  py: number,
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  const [ax, ay] = a;
  const [bx, by] = b;
  const t = Math.max(
    0,
    Math.min(
      1,
      ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2),
    ),
  );
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

function inEye(x: number, y: number, pose: Pose): boolean {
  return EYE_X.some((x0) => {
    const cx = x0 + pose.eyeShift;
    switch (pose.eyes) {
      case "open":
        return ((x - cx) / EYE_RX) ** 2 + ((y - EYE_Y) / EYE_RY) ** 2 <= 1;
      case "closed":
        return false;
      case "squint": {
        const apex: [number, number] = [cx, EYE_Y - 6];
        return (
          segDist(x, y, [cx - 5, EYE_Y + 4], apex) <= SQUINT_W / 2 ||
          segDist(x, y, apex, [cx + 5, EYE_Y + 4]) <= SQUINT_W / 2
        );
      }
      case "slit":
        return Math.abs(x - cx) <= EYE_RX && Math.abs(y - EYE_Y) <= SLIT_H / 2;
      default: {
        const unreachable: never = pose.eyes;
        return unreachable;
      }
    }
  });
}

/** Canvas radial gradient: stops 0 → 255, 0.35 → 225, 1 → floor. */
function glow(x: number, y: number): number {
  const d = Math.hypot(x - W / 2, y - GLOW_CY);
  const t = Math.min(1, Math.max(0, (d - GLOW_R0) / (GLOW_R1 - GLOW_R0)));
  return t < 0.35 ? 255 - 30 * (t / 0.35) : 225 + (FLOOR - 225) * ((t - 0.35) / 0.65);
}

/** The §2.2 source bitmap for one pose. Eyes and the outside are alpha 0. */
export function glyphBitmap(pose: Pose = BASE_POSE): Frame {
  const data = new Uint8ClampedArray(W * H * 4);
  // Squash maps a pixel back into the unsquashed shape, anchored at the bottom edge.
  const unsquash = (y: number): number => H - (H - y) / pose.squash;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let covered = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = unsquash(y + (sy + 0.5) / SS);
          if (inGhost(px, py) && !inEye(px, py, pose)) covered++;
        }
      }
      const i = (y * W + x) * 4;
      data.fill(glow(x + 0.5, unsquash(y + 0.5)), i, i + 3);
      data[i + 3] = (covered / (SS * SS)) * 255;
    }
  }
  return { width: W, height: H, data };
}

// ---- Moods (§4): engine option changes + bitmap poses, fixed seeds ------------------------------

export type Mood = "idle" | "waiting" | "working" | "done" | "error" | "sleeping";
export type MascotSize = 40 | 48 | 64;
export interface MoodFrames {
  cols: number;
  fps: number;
  frames: string[];
}
export type FrameSet = Record<MascotSize, Partial<Record<Mood, MoodFrames>>>;

/** §2.3 base options; everything else is the engine default. Never `background: "light"`/`invert`. */
const BASE: Partial<RenderOptions> = Object.freeze({
  mode: "tone",
  ramp: RAMPS.standard,
  dither: "noise",
  ditherStrength: 0.7,
  gamma: 0.9,
  background: "transparent",
});
const SEEDS: readonly number[] = [1, 2, 3];
const seed = (i: number): number => SEEDS[i % SEEDS.length]!;

interface Shot {
  readonly seed: number;
  readonly pose?: Partial<Pose>;
  readonly opts?: Partial<RenderOptions>;
}
interface MoodPlan {
  readonly fps: number;
  readonly shots: readonly Shot[];
  /** Overlay the drifting `z` glyphs (sleeping). */
  readonly zzz?: true;
}

const seq = (n: number, f: (i: number) => Shot): Shot[] =>
  Array.from({ length: n }, (_, i) => f(i));
const SQUINT: Partial<Pose> = { eyes: "squint" };

/** 4 s at 5 fps: breathe, then eyes fill (blink), then one dim frame (cursor-blink). */
function idleShot(i: number): Shot {
  if (i === 18) return { seed: 1, pose: { eyes: "closed" } };
  if (i === 19) return { seed: 1, opts: { gamma: 0.6 } };
  return { seed: seed(i) };
}

const PLANS: Readonly<Record<Mood, MoodPlan>> = {
  idle: { fps: 5, shots: seq(20, idleShot) },
  // 6 s at 5 fps; the last 3 frames glance 4 px toward the drop zone / text field.
  waiting: {
    fps: 5,
    shots: seq(30, (i) => (i >= 27 ? { seed: seed(i), pose: { eyeShift: 4 } } : { seed: seed(i) })),
  },
  working: { fps: 10, shots: seq(3, (i) => ({ seed: seed(i), opts: { ditherStrength: 1 } })) },
  // Flash at gamma 1.6, hold the squint 400 ms, land on idle frame 0 (non-looping).
  done: {
    fps: 5,
    shots: [
      { seed: 1, pose: SQUINT, opts: { gamma: 1.6 } },
      { seed: 2, pose: SQUINT },
      { seed: 3, pose: SQUINT },
      { seed: 1 },
    ],
  },
  error: {
    fps: 1,
    shots: [{ seed: 1, pose: { eyes: "slit", squash: 0.9 }, opts: { contrast: -0.4 } }],
  },
  sleeping: {
    fps: 1,
    shots: seq(4, () => ({ seed: 1, pose: { eyes: "closed" }, opts: { gamma: 0.6 } })),
    zzz: true,
  },
};

/** §5: only the pairs a placement uses are generated (§7.2 budget). */
const PLACED: Readonly<Record<MascotSize, readonly Mood[]>> = {
  40: ["idle", "waiting", "working", "done", "error", "sleeping"],
  48: ["idle", "sleeping"],
  64: ["idle", "done"],
};
const SIZES: readonly MascotSize[] = [40, 48, 64];

/** One engine render as `rows` lines, each padded to exactly `cols`. */
function shoot(cols: number, shot: Shot): string {
  const frame = glyphBitmap({ ...BASE_POSE, ...shot.pose });
  const cells = render(frame, { ...BASE, ...shot.opts, cols, seed: shot.seed });
  return toText(cells)
    .split("\n")
    .map((row) => row.padEnd(cols))
    .join("\n");
}

/** Two `z`s on a 4-step up-right diagonal, half a cycle apart, right of the dome. */
function withZ(frame: string, cols: number, step: number): string {
  const rows = frame.split("\n");
  for (const k of [step % 4, (step + 2) % 4]) {
    const r = 4 - k;
    const c = cols - 5 + k;
    const row = rows[r];
    if (row !== undefined) rows[r] = `${row.slice(0, c)}z${row.slice(c + 1)}`;
  }
  return rows.join("\n");
}

function moodFrames(cols: MascotSize, mood: Mood): MoodFrames {
  const plan = PLANS[mood];
  const frames = plan.shots.map((shot, i) => {
    const text = shoot(cols, shot);
    return plan.zzz === true ? withZ(text, cols, i) : text;
  });
  return { cols, fps: plan.fps, frames };
}

export function buildFrames(): FrameSet {
  const forSize = (cols: MascotSize): Partial<Record<Mood, MoodFrames>> => {
    const set: Partial<Record<Mood, MoodFrames>> = {};
    for (const mood of PLACED[cols]) set[mood] = moodFrames(cols, mood);
    return set;
  };
  return { 40: forSize(40), 48: forSize(48), 64: forSize(64) };
}

// ---- Typographic mark (§2.4), emitter, CLI entry -------------------------------------------------

/** Hand-set 5-line mark, verbatim. Also in packages/cli/src/banner.ts and README.md (tests). */
export const GLYPH_MARK: string = [
  '   .-"""-.',
  "  /  o o  \\",
  " |   .:.   |",
  " |  :%@%:  |",
  "  \\/\\/^\\/\\/",
].join("\n");

const HEADER = `// GENERATED by scripts/gen-mascot.ts — do not edit
// Regenerate: pnpm -C apps/web gen:mascot, review this diff, then pnpm -C apps/web test -u

export type Mood = "idle" | "waiting" | "working" | "done" | "error" | "sleeping";
export type MascotSize = 40 | 48 | 64;

export interface MoodFrames {
  cols: number;
  fps: number;
  frames: string[]; // each frame is newline-joined rows
}
`;

/** frames.ts source: each distinct frame string once (`const fN`), referenced by the lists. */
export function emitFramesModule(set: FrameSet): string {
  const ids = new Map<string, string>();
  const ref = (s: string): string => {
    const known = ids.get(s);
    if (known !== undefined) return known;
    const id = `f${ids.size}`;
    ids.set(s, id);
    return id;
  };
  const sizes = SIZES.map((size) => {
    const moods = PLACED[size].map((mood) => {
      const m = set[size][mood]!;
      return `    ${mood}: { cols: ${m.cols}, fps: ${m.fps}, frames: [${m.frames.map(ref).join(", ")}] },`;
    });
    return `  ${size}: {\n${moods.join("\n")}\n  },`;
  });
  const consts = [...ids].map(([text, id]) => `const ${id} = ${JSON.stringify(text)};`);
  return [
    HEADER,
    consts.join("\n"),
    "",
    `export const GLYPH_MARK: string = ${JSON.stringify(GLYPH_MARK)};`,
    "",
    "export const FRAMES: Record<MascotSize, Partial<Record<Mood, MoodFrames>>> = {",
    ...sizes,
    "};",
    "",
  ].join("\n");
}

// ---- Source form (§3.3): the same silhouette as SVG for icons and the OG mark --------------------

const n = (v: number): number => Number(v.toFixed(2));

/** The dark-theme `--accent` (src/index.css): the mascot's green. Icons and the OG image use it. */
export const ACCENT = "#7ade52";

/** Ghost on the dark tile: accent glow (gradient floor 0.18 of the accent), eye holes masked out. */
export function glyphSvg(): string {
  const half = SCALLOP / 2;
  const hem = [0, 1, 2]
    .map((i) => {
      const x0 = R - i * SCALLOP;
      return `Q${n(x0 - half / 2)} ${HEM + 30} ${n(x0 - half)} ${HEM + 8}Q${n(x0 - 1.5 * half)} ${HEM - 12} ${n(x0 - SCALLOP)} ${HEM}`;
    })
    .join("");
  const d = `M${L} ${HEM}L${L} ${DOME_Y}A${RAD} ${RAD} 0 0 1 ${R} ${DOME_Y}L${R} ${HEM}${hem}Z`;
  const eyes = EYE_X.map(
    (x) => `<ellipse cx="${x}" cy="${EYE_Y}" rx="${EYE_RX}" ry="${EYE_RY}"/>`,
  ).join("");
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="-20 0 168 168">',
    "<title>asciilab</title>",
    "<defs>",
    `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${n(GLOW_CY)}" r="${GLOW_R1}">`,
    `<stop offset="0" stop-color="${ACCENT}"/><stop offset="0.35" stop-color="#6bc348"/><stop offset="1" stop-color="#16280f"/>`,
    "</radialGradient>",
    `<mask id="m"><rect x="-20" width="168" height="168" fill="#fff"/><g fill="#000">${eyes}</g></mask>`,
    '<filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>',
    "</defs>",
    '<rect x="-20" width="168" height="168" rx="24" fill="#0b0b0c"/>',
    `<path d="${d}" fill="${ACCENT}" opacity="0.45" filter="url(#b)" mask="url(#m)"/>`,
    `<path d="${d}" fill="url(#g)" mask="url(#m)"/>`,
    "</svg>",
  ].join("");
}

if (import.meta.main) {
  const out = fileURLToPath(new URL("../src/mascot/frames.ts", import.meta.url));
  const biome = fileURLToPath(new URL("../../../node_modules/.bin/biome", import.meta.url));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, emitFramesModule(buildFrames()));
  execFileSync(biome, ["format", "--write", out], { stdio: "inherit" });
  console.log("wrote src/mascot/frames.ts");
}
