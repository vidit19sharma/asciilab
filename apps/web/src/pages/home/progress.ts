/** 0 when the track top reaches `inset`, 1 when its bottom reaches the viewport bottom. */
export function heroProgress(top: number, height: number, viewport: number, inset: number): number {
  const span = height - (viewport - inset);
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (inset - top) / span));
}
