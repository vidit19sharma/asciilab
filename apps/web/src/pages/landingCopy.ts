export const landing = {
  showcaseHeading: "One image, five ways",
  showcaseBody:
    "The same scene through every render mode. Each tile is live engine output, drawn when this page loads.",
  showcaseRail: "Render mode examples, scrollable",
  showcase: {
    tone: { title: "Tone", body: "Brightness mapped onto a character ramp." },
    edge: { title: "Edge", body: "Contours traced as line art." },
    braille: { title: "Braille", body: "2×4 dots per cell, with Bayer 4×4 dithering." },
    blocks: { title: "Blocks", body: "Unicode half, quadrant and sextant blocks." },
    glyph: { title: "Glyph", body: "The best-fitting character shape, in truecolour." },
  },
  showcaseLabel: (mode: string): string => `The demo scene rendered in ${mode} mode`,
  featuresHeading: "What it does",
  features: [
    {
      key: "dither",
      title: "Real dithering and colour",
      sampleLabel:
        "A colour-gradient sphere rendered in tone mode with truecolour foreground and Floyd–Steinberg dithering",
      body: "Six dithers from ordered Bayer to Floyd–Steinberg and Atkinson, plus 16-colour, 256-colour and truecolour foreground or foreground+background output for ANSI terminals.",
    },
    {
      key: "exports",
      title: "Exports that match the preview",
      sampleLabel: "Export formats",
      body: "Copy plain text, ANSI or HTML, or download at 1×, 2× or 4× — with a transparent background if you want one.",
    },
    {
      key: "banner",
      title: "Text banners",
      sampleLabel: "asciilab in the slant FIGlet font",
      body: "Type a message, pick a bundled FIGlet font and layout, and copy the banner as text.",
    },
  ],
  bannerLink: "Make a banner",
  howHeading: "How it works",
  howSteps: [
    {
      title: "Decoded in the browser",
      body: "Your image is decoded by the browser into raw pixels — it never leaves the tab.",
    },
    {
      title: "Rendered in a Web Worker",
      body: "A Web Worker samples the pixels into a grid of character cells, applying tone, dithering and colour.",
    },
    {
      title: "Serialised to your format",
      body: "The cells are drawn as text in the preview, and serialised to whichever format you export.",
    },
  ],
  privacyPromise:
    "There is no server: no uploads, no accounts, no cookies. A strict Content-Security-Policy (connect-src 'self') blocks scripts from uploading your image anywhere.",
  privacyCaveat:
    "One exception: loading an image by URL makes your browser fetch it from that site, which sees a normal image request.",
  privacyLink: "Read the privacy details",
  faqHeading: "Frequently asked questions",
  devHeading: "Also a CLI and a library",
  devBody: "The same engine runs in your terminal and in your own code.",
  commands: [
    { cmd: "npx asciilab photo.jpg -w 80", pkg: "asciilab" },
    { cmd: "npm i @asciilab/engine", pkg: "@asciilab/engine" },
  ],
  copyCommand: "Copy command",
  copied: "Copied",
  npmLink: (pkg: string): string => `${pkg} on npm`,
} as const;

export const faq: readonly { readonly q: string; readonly a: string }[] = [
  {
    q: "How do I convert an image to ASCII?",
    a: "Drop, paste or pick an image above. The image to ASCII conversion runs instantly in your browser; adjust columns and mode, then copy or download the result.",
  },
  {
    q: "Can I turn a photo into ASCII art?",
    a: "Yes. For photo to ASCII art, start with Tone mode and a Floyd–Steinberg or Atkinson dither, raise contrast a little, and try Glyph mode for sharper detail.",
  },
  {
    q: "Is this ASCII art generator free and open source?",
    a: "Yes. asciilab is a free ASCII art generator released under the MIT licence. The web app, the asciilab CLI and the @asciilab/engine library are all on GitHub and npm.",
  },
  {
    q: "What is braille art?",
    a: "Braille art uses the Unicode braille patterns (U+2800–U+28FF): each character holds a 2×4 grid of dots, giving eight times the resolution of one character per cell. Pick Braille mode.",
  },
  {
    q: "How do I make ANSI art for a terminal?",
    a: "Choose a colour mode (FG or FG+BG) and a depth your terminal supports, then Copy ANSI or download .ansi and print it with cat. Truecolour works in most modern terminals.",
  },
  {
    q: "Can I use it as a FIGlet online banner maker?",
    a: "Yes. The Text tab is a FIGlet online renderer: type a message, pick a font and layout, and copy the banner.",
  },
  {
    q: "How many columns should I use?",
    a: "80 columns fits a classic terminal; 100–160 suits READMEs and wide screens. Above about 200 columns detail mostly comes from your font size, not the converter.",
  },
  {
    q: "Why does my output look squashed or stretched?",
    a: "Character cells are taller than they are wide. Keep Auto aspect on, or set Cell aspect to your font's width/height ratio (about 0.5 for most monospace fonts).",
  },
  {
    q: "How do I paste ASCII art into Discord or a README?",
    a: "Copy text and wrap it in a fenced code block (three backticks) so the monospace layout survives. Colour needs ANSI, which only Discord's ansi code blocks and terminals render.",
  },
  {
    q: "Are my images uploaded anywhere?",
    a: "No. Everything runs on your device in a Web Worker; there is no backend to upload to. You can check the network tab or read the privacy page.",
  },
];
