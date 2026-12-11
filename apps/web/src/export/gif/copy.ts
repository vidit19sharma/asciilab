/** GIF dialog copy; lives with the lazy GIF chunk so the entry never ships it. */
export const gifCopy = {
  title: "Animated GIF",
  animation: "Animation",
  size: "Size",
  export: "Export GIF",
  cancel: "Cancel",
  making: "Making GIF…",
  done: "GIF downloaded",
  cancelled: "Cancelled",
  failed: "Could not make the GIF",
  progress: "GIF progress",
  reasons: {
    colour: "Only for single-colour art",
    source: "Needs a photo",
    size: "Reduce columns to export this image",
  },
  animations: {
    develop: { name: "Develop", body: "Rows appear from top to bottom" },
    shimmer: { name: "Shimmer", body: "Characters flicker like film grain" },
    scanline: { name: "Scanline", body: "A bright band sweeps down" },
    typewriter: { name: "Typewriter", body: "Typed out character by character" },
    glow: { name: "Glow", body: "The art pulses green" },
  },
} as const;
