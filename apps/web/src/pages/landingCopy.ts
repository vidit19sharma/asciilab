export const landing = {
  valueProp:
    "Tone, edge, braille, block and glyph-match modes with real dithering and colour. Runs entirely on your device — nothing is uploaded.",
  featuresHeading: "What it does",
  features: [
    {
      key: "modes",
      title: "Five render modes",
      sampleLabel: "A shaded sphere rendered in braille mode",
      body: "Classic tone ramps, edge-traced line art, braille dots at 2×4 sub-cell resolution, Unicode half/quadrant/sextant blocks, and glyph matching that picks the character whose shape best fits each cell.",
    },
    {
      key: "dither",
      title: "Colour and dithering",
      sampleLabel: "A shaded sphere rendered in tone mode with Floyd–Steinberg dithering",
      body: "Seven dithers from ordered Bayer to Floyd–Steinberg and Atkinson, plus 16-colour, 256-colour and truecolour foreground or foreground+background output for ANSI terminals.",
    },
    {
      key: "blocks",
      title: "Exports",
      sampleLabel: "A shaded sphere rendered with quadrant blocks",
      body: "Copy plain text, ANSI or HTML, or download .txt, .ansi, .html, .svg and .png at 1×, 2× or 4× — with a transparent background if you want one. Every export matches the preview.",
    },
  ],
  howHeading: "How it works",
  howSteps: [
    "Your image is decoded by the browser into raw pixels — it never leaves the tab.",
    "A Web Worker samples the pixels into a grid of character cells, applying tone, dithering and colour.",
    "The cells are drawn as text in the preview, and serialized to whichever format you export.",
  ],
  privacyPromise:
    "There is no server: no uploads, no accounts, no cookies. A strict Content-Security-Policy blocks any code path from sending your image anywhere.",
  privacyCaveat:
    "One caveat: loading an image by URL makes your browser fetch it from that site, which sees a normal image request.",
  privacyLink: "Read the privacy details",
  faqHeading: "Frequently asked questions",
  textValueProp:
    "Type a message, pick from bundled FIGlet fonts, and copy the banner as text — rendered on your device.",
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
