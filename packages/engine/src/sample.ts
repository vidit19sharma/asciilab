import { SRGB_TO_LINEAR } from "./srgb.ts";
import type { Background, Frame } from "./types.ts";

export interface SubcellField {
  readonly w: number;
  readonly h: number;
  /** Linear-light RGB 0..1, length w*h*3, composited over the background. */
  readonly rgb: Float32Array;
  /** Coverage-weighted source alpha 0..1, length w*h. */
  readonly alpha: Float32Array;
}

export function createSubcellField(w: number, h: number): SubcellField {
  return { w, h, rgb: new Float32Array(w * h * 3), alpha: new Float32Array(w * h) };
}

function positiveInt(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${name} must be a positive integer`);
  }
}

/** Area-average the frame into a (cols*sx)×(rows*sy) subcell grid in linear light. */
export function sampleFrame(
  frame: Frame,
  cols: number,
  rows: number,
  sx: number,
  sy: number,
  background: Background,
  out?: SubcellField,
): SubcellField {
  const fw = frame.width;
  const fh = frame.height;
  positiveInt("frame.width", fw);
  positiveInt("frame.height", fh);
  if (frame.data.length !== fw * fh * 4) {
    throw new RangeError(`frame.data length must be ${fw * fh * 4}, got ${frame.data.length}`);
  }
  positiveInt("cols", cols);
  positiveInt("rows", rows);
  positiveInt("sx", sx);
  positiveInt("sy", sy);

  const w = cols * sx;
  const h = rows * sy;
  const field = out !== undefined && out.w === w && out.h === h ? out : createSubcellField(w, h);
  const { rgb, alpha } = field;
  const data = frame.data;
  // 'transparent' composites over black like 'dark' (straight RGB under zero alpha is
  // undefined); `alpha` carries what a later stage needs to blank transparent cells.
  const base = background === "light" ? 1 : 0;
  const kx = fw / w;
  const ky = fh / h;

  for (let Y = 0; Y < h; Y++) {
    const y0 = Y * ky;
    const y1 = (Y + 1) * ky;
    const py1 = Math.min(fh, Math.ceil(y1));
    for (let X = 0; X < w; X++) {
      const x0 = X * kx;
      const x1 = (X + 1) * kx;
      const px1 = Math.min(fw, Math.ceil(x1));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      for (let py = Math.floor(y0); py < py1; py++) {
        const wy = Math.min(y1, py + 1) - Math.max(y0, py);
        for (let px = Math.floor(x0); px < px1; px++) {
          const wgt = wy * (Math.min(x1, px + 1) - Math.max(x0, px));
          const i = (py * fw + px) * 4;
          const pa = data[i + 3]! / 255;
          const bg = (1 - pa) * base;
          r += wgt * (SRGB_TO_LINEAR[data[i]!]! * pa + bg);
          g += wgt * (SRGB_TO_LINEAR[data[i + 1]!]! * pa + bg);
          b += wgt * (SRGB_TO_LINEAR[data[i + 2]!]! * pa + bg);
          a += wgt * pa;
          area += wgt;
        }
      }
      const o = Y * w + X;
      rgb[o * 3] = Math.min(1, r / area);
      rgb[o * 3 + 1] = Math.min(1, g / area);
      rgb[o * 3 + 2] = Math.min(1, b / area);
      alpha[o] = Math.min(1, a / area);
    }
  }
  return field;
}

/** Mean subcell alpha per cell; length (w/sx)*(h/sy). */
export function cellAlpha(
  field: SubcellField,
  sx: number,
  sy: number,
  out?: Float32Array,
): Float32Array {
  positiveInt("sx", sx);
  positiveInt("sy", sy);
  if (field.w % sx !== 0) throw new RangeError(`sx must divide field.w (${field.w})`);
  if (field.h % sy !== 0) throw new RangeError(`sy must divide field.h (${field.h})`);
  const cols = field.w / sx;
  const rows = field.h / sy;
  const n = cols * rows;
  const result = out !== undefined && out.length === n ? out : new Float32Array(n);
  const inv = 1 / (sx * sy);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sum = 0;
      for (let y = cy * sy; y < (cy + 1) * sy; y++) {
        for (let x = cx * sx; x < (cx + 1) * sx; x++) sum += field.alpha[y * field.w + x]!;
      }
      result[cy * cols + cx] = sum * inv;
    }
  }
  return result;
}
