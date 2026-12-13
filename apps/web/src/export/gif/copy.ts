/** Animated GIF copy; lives with the lazy Animate chunk so the entry never ships it. */
export const gifCopy = {
  title: "Animated GIF",
  lede: "Pick an animation and watch it play on your art, exactly as the GIF will.",
  animation: "Animation",
  size: "Size",
  export: "Export GIF",
  cancel: "Cancel",
  making: "Making GIF…",
  done: "GIF downloaded",
  cancelled: "Cancelled",
  failed: "Could not make the GIF",
  progress: "GIF progress",
  pause: "Pause",
  play: "Play",
  pauseLabel: "Pause preview",
  playLabel: "Play preview",
  preparing: "Preparing…",
  empty: { image: "Load an image to animate it", text: "Type some text to animate it" },
  reasons: {
    colour: "Only for single-colour art",
    source: "Needs a photo",
    size: "Reduce columns to export this image",
  },
  animations: {
    develop: { name: "Develop", body: "Rows appear top to bottom" },
    shimmer: { name: "Shimmer", body: "Flickers like film grain" },
    scanline: { name: "Scanline", body: "A bright band sweeps down" },
    typewriter: { name: "Typewriter", body: "Typed out like a terminal" },
    glow: { name: "Glow", body: "The art pulses green" },
  },
} as const;

/** The readout under the preview: `483 × 476 px · 3 s loop`. */
export const gifReadout = (w: number, h: number, seconds: number): string =>
  `${w} × ${h} px · ${seconds} s loop`;
