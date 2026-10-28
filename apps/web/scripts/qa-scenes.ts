// Procedural, licence-free pixel functions for the QA inputs (see gen-qa-images.ts).
type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];
export type Pixel = (x: number, y: number) => Rgba;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Antialiased coverage of a signed distance (px, negative inside). */
const cov = (d: number): number => Math.max(0, Math.min(1, 0.5 - d));
const over = (base: Rgb, top: Rgb, a: number): Rgb => [
  mix(base[0], top[0], a),
  mix(base[1], top[1], a),
  mix(base[2], top[2], a),
];
const circle = (x: number, y: number, cx: number, cy: number, r: number): number =>
  Math.hypot(x - cx, y - cy) - r;
const box = (x: number, y: number, r: readonly [number, number, number, number]): number => {
  const [x0, y0, x1, y1] = r;
  const dx = Math.max(x0 - x, x - x1);
  const dy = Math.max(y0 - y, y - y1);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
};
const segment = (x: number, y: number, s: readonly [number, number, number, number]): number => {
  const [ax, ay, bx, by] = s;
  const [px, py, qx, qy] = [x - ax, y - ay, bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, (px * qx + py * qy) / (qx * qx + qy * qy)));
  return Math.hypot(px - qx * t, py - qy * t);
};
const opaque = (c: Rgb): Rgba => [c[0], c[1], c[2], 255];

/** Sky gradient + seeded ridges + a sun: the "photo-like" base for photo/panorama/portrait. */
export function landscape(w: number, h: number, seed: number): Pixel {
  const rnd = mulberry32(seed);
  const horizon = h * 0.62;
  const ridges = [0, 1, 2].map((k) => {
    const waves = Array.from({ length: 4 }, (_, j) => ({
      f: ((j + 1) * (2 + rnd() * 3)) / w,
      p: rnd() * Math.PI * 2,
      a: (h * 0.16) / (j + 1.2) / (k + 1),
    }));
    return (x: number): number =>
      horizon +
      k * h * 0.09 -
      waves.reduce((s, v) => s + v.a * (1 + Math.sin(x * v.f * 6 + v.p)), 0);
  });
  const shades: readonly Rgb[] = [
    [150, 150, 175],
    [95, 110, 100],
    [50, 60, 48],
  ];
  const sun = { x: w * 0.7, y: h * 0.28, r: Math.min(w, h) * 0.08 };
  return (x, y) => {
    for (let k = 2; k >= 0; k--) {
      const top = ridges[k]?.(x) ?? h;
      const shade = shades[k];
      if (shade !== undefined && y >= top)
        return opaque(over(shade, [20, 24, 20], Math.min(0.6, (y - top) / h)));
    }
    const t = y / horizon;
    const sky: Rgb = [mix(40, 245, t ** 1.4), mix(70, 190, t), mix(140, 150, t)];
    const glow = Math.exp(-((circle(x, y, sun.x, sun.y, 0) / (sun.r * 3)) ** 2)) * 0.5;
    return opaque(
      over(
        over(sky, [255, 235, 190], glow),
        [255, 248, 225],
        cov(circle(x, y, sun.x, sun.y, sun.r)),
      ),
    );
  };
}

export function photo(): Pixel {
  const base = landscape(800, 600, 101);
  return (x, y) => {
    let c: Rgb = [base(x, y)[0], base(x, y)[1], base(x, y)[2]];
    c = over(c, [180, 60, 50], cov(box(x, y, [130, 330, 250, 430]))); // house
    c = over(
      c,
      [90, 30, 30],
      cov(segment(x, y, [120, 335, 190, 280]) - 6) + cov(segment(x, y, [190, 280, 260, 335]) - 6),
    );
    c = over(c, [250, 220, 120], cov(box(x, y, [170, 360, 205, 395]))); // lit window
    c = over(c, [40, 90, 40], cov(circle(x, y, 360, 420, 45))); // tree crown
    c = over(c, [70, 50, 30], cov(box(x, y, [352, 450, 368, 520])));
    return opaque(c);
  };
}

export function logo(): Pixel {
  const ink: Rgb = [24, 72, 200];
  return (x, y) => {
    let c: Rgb = [255, 255, 255];
    c = over(c, ink, cov(circle(x, y, 256, 190, 120)));
    c = over(c, [255, 255, 255], cov(box(x, y, [206, 140, 306, 240])));
    c = over(c, ink, cov(circle(x, y, 256, 190, 28)));
    for (const [x0, x1] of [
      [96, 196],
      [212, 300],
      [316, 416],
    ] as const)
      c = over(c, ink, cov(box(x, y, [x0, 360, x1, 392])));
    c = over(c, ink, cov(box(x, y, [156, 412, 356, 428])));
    return opaque(c);
  };
}

export function lineArt(): Pixel {
  const star = Array.from({ length: 10 }, (_, k) => {
    const a = (k * Math.PI) / 5 - Math.PI / 2;
    const r = k % 2 === 0 ? 150 : 62;
    return [300 + r * Math.cos(a), 300 + r * Math.sin(a)] as const;
  });
  const strokes = star.map(([ax, ay], k) => {
    const [bx, by] = star[(k + 1) % star.length] ?? [ax, ay];
    return [ax, ay, bx, by] as const;
  });
  return (x, y) => {
    let d = Math.abs(circle(x, y, 300, 300, 240));
    d = Math.min(d, Math.abs(circle(x, y, 300, 300, 200)));
    for (const s of strokes) d = Math.min(d, segment(x, y, s));
    d = Math.min(d, segment(x, y, [60, 560, 540, 560]), segment(x, y, [60, 40, 540, 40]));
    const v = 255 * (1 - cov(d - 1.2));
    return [v, v, v, 255];
  };
}

export function darkScene(): Pixel {
  return (x, y) => {
    const v = 6 + (y / 500) * 12 + Math.sin(x * 0.01) * 3;
    let c: Rgb = [v, v, v * 1.3];
    c = over(c, [255, 230, 160], Math.exp(-((circle(x, y, 610, 140, 0) / 70) ** 2)) * 0.35);
    c = over(c, [255, 244, 210], cov(circle(x, y, 610, 140, 22)));
    c = over(c, [14, 14, 18], cov(box(x, y, [0, 430, 800, 500]))); // ground
    return opaque(c);
  };
}

export function transparent(): Pixel {
  return (x, y) => {
    const ring = Math.abs(circle(x, y, 200, 200, 130)) - 34;
    const a = Math.max(cov(ring), cov(circle(x, y, 200, 200, 40)));
    const t = Math.atan2(y - 200, x - 200) / (2 * Math.PI) + 0.5;
    return [mix(230, 40, t), mix(60, 200, t), mix(90, 230, 1 - t), 255 * a];
  };
}

export function tinyIcon(): Pixel {
  return (x, y) => {
    const [cx, cy] = [x + 0.5, y + 0.5];
    let c: Rgb = [240, 240, 240];
    c = over(c, [250, 200, 40], cov(circle(cx, cy, 16, 16, 14)));
    c = over(c, [40, 30, 20], cov(circle(cx, cy, 11, 12, 2)) + cov(circle(cx, cy, 21, 12, 2)));
    c = over(c, [40, 30, 20], cov(Math.abs(circle(cx, cy, 16, 16, 8)) - 1) * (cy > 18 ? 1 : 0));
    return opaque(c);
  };
}

export function terminal(): Pixel {
  const rnd = mulberry32(42);
  const [cw, lh] = [9, 18];
  const lines = Array.from({ length: 30 }, (_, row) => {
    const words: [number, number][] = [];
    let col = row % 5 === 0 ? 2 : 0; // prompt lines start with "$ "
    const len = Math.floor(rnd() * 90) + 10;
    while (col < len) {
      const n = 2 + Math.floor(rnd() * 9);
      words.push([col, Math.min(len, col + n)]);
      col += n + 1;
    }
    return words;
  });
  return (x, y) => {
    if (y < 28) return opaque(y < 27 ? [225, 225, 228] : [180, 180, 185]); // title bar
    const row = Math.floor((y - 36) / lh);
    const inGlyph = (y - 36) % lh >= 3 && (y - 36) % lh < 15;
    const col = (x - 16) / cw;
    const words = lines[row];
    const ink =
      words !== undefined &&
      inGlyph &&
      ((row % 5 === 0 && col >= 0 && col < 1) || words.some(([a, b]) => col >= a && col < b));
    return opaque(ink && (x - 16) % cw < cw - 1 ? [10, 10, 10] : [255, 255, 255]);
  };
}

export function noisy(): Pixel {
  const rnd = mulberry32(9001);
  return (x, y) => {
    const t = (x / 800 + y / 600) / 2;
    const n = (rnd() - 0.5) * 80;
    return [mix(30, 230, t) + n, mix(120, 60, t) + n, mix(200, 40, t) + n, 255];
  };
}

export function portrait(): Pixel {
  return (x, y) => {
    let c: Rgb = [mix(70, 200, y / 800), mix(80, 170, y / 800), mix(110, 150, y / 800)];
    const light = Math.max(0, 1 - Math.hypot(x - 180, y - 230) / 260);
    const skin = over([150, 105, 80], [240, 200, 170], light);
    c = over(c, [40, 45, 70], cov(Math.hypot((x - 225) / 1.6, y - 800) - 150)); // shoulders
    c = over(c, skin, cov(box(x, y, [195, 380, 255, 470]))); // neck
    c = over(c, skin, cov(Math.hypot((x - 225) * 1.15, y - 280) - 120)); // head
    c = over(c, [45, 30, 25], cov(Math.hypot((x - 225) * 1.1, y - 220) - 125) * (y < 230 ? 1 : 0)); // hair
    return opaque(c);
  };
}
