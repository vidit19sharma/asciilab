export const strings = {
  wordmark: "asciilab",
  wordmarkDot: ".",
  skipLink: "Skip to content",
  tabs: { label: "Mode", image: "Image", text: "Text" },
  badge: "Runs on your device. Nothing is uploaded.",
  badgeShort: "Private",
  theme: {
    label: { system: "Theme: system", dark: "Theme: dark", light: "Theme: light" },
    glyph: { system: "◐", dark: "●", light: "○" },
  },
  github: "GitHub",
  footer: {
    github: "GitHub",
    npm: "npm",
    privacy: "Privacy",
    about: "About",
    license: "MIT licensed",
    navLabel: "Footer",
  },
  image: { title: "asciilab", h1: "Image to ASCII art, in your browser" },
  text: { title: "Text to ASCII", h1: "Text to ASCII banner" },
  privacy: {
    title: "Privacy",
    h1: "Privacy",
    local:
      "All conversion happens in your browser, in a Web Worker. Your image never leaves your device.",
    nothing: "No accounts, no cookies, no uploads, no server-side processing.",
    urlCaveat:
      "The one caveat: if you load an image by URL, your browser fetches it directly from that site, which sees a normal image request from you. Nothing goes to asciilab's servers, because there are none.",
    analytics:
      "Analytics: anonymous page-view counts via Cloudflare Web Analytics (no cookies, no fingerprinting), only on the production site.",
    cspBefore: "A strict Content-Security-Policy, including ",
    cspDirective: "connect-src 'self'",
    cspAfter:
      ", prevents any code path from sending your data anywhere else. You can verify all of this in the ",
    cspLink: "source code on GitHub",
    cspEnd: ".",
  },
  about: {
    title: "About",
    h1: "About",
    what: "asciilab is a free, open-source (MIT) converter that turns images and text into terminal art, entirely in your browser.",
    modes:
      "Five render modes: classic ASCII ramps, ANSI color, braille dots, Unicode block art, and FIGlet text banners.",
    creditsHeading: "Credits",
    credits: [
      "FIGlet fonts — figlet.org contributors",
      "JetBrains Mono — SIL Open Font License",
      "Inspired by chafa (hpjansson)",
    ],
  },
  notFound: { title: "Page not found", h1: "Page not found", home: "Go to the converter" },
  errors: {
    decode: (name: string): string =>
      `Couldn't decode ${name}. Supported: PNG, JPEG, WebP, GIF, BMP, AVIF.`,
    url: "That site doesn't allow direct loading. Download the image and drop it here instead.",
    tooLarge: "This image is too large to process in the browser (max 64 megapixels).",
    workerCrash: "Rendering failed. Reload the page; if it persists, open an issue.",
    issueLink: "Open an issue",
  },
  issuesUrl: "https://github.com/vidit19sharma/asciilab/issues",
  notices: {
    downscaled: (width: number, height: number): string =>
      `Downscaled from ${width}×${height} for speed. Output quality is unaffected at ≤400 columns.`,
    workFactorLowered: (value: number): string =>
      `Glyph matching was slow, so work factor was lowered to ${value}.`,
  },
  output: {
    ariaLabel: (cols: number, rows: number): string =>
      `Text art output, ${cols} by ${rows} characters`,
    fontSize: "Preview font size",
    plainText: "Show as plain text",
    empty: "Drop an image, paste, or load the demo",
    loadDemo: "Load demo image",
  },
  status: {
    line: (cols: number, rows: number, mode: string, ms: number): string =>
      `${cols} × ${rows} cells · ${mode} · ${ms} ms`,
    rendering: "rendering…",
    loading: "loading…",
  },
  source: {
    heading: "Source",
    dropzone: "Drop an image here, or click to choose a file",
    dropHint: "Drop, click, or paste an image",
    formats: "PNG, JPEG, WebP, GIF, BMP, AVIF",
    urlLabel: "Image URL",
    urlPlaceholder: "https://…",
    load: "Load",
    replace: "Replace",
    clear: "Clear",
    size: (w: number, h: number): string => `${w} × ${h}`,
    original: (w: number, h: number): string => `from ${w} × ${h}`,
  },
  controls: { heading: "Controls" },
} as const;
