import type { Background } from "@asciilab/engine";

/** Page fill and default text colour per background — mirrors OutputPane's preview surfaces. */
export const PREVIEW_COLORS: Readonly<Record<Background, { page: string | null; text: string }>> = {
  dark: { page: "#000", text: "#e8e8ea" },
  light: { page: "#fff", text: "#161618" },
  transparent: { page: null, text: "#161618" },
};

export interface HtmlDocStyle {
  background: string;
  color: string;
  fontFamily: string;
}

export function documentStyle(background: Background, fontFamily: string): HtmlDocStyle {
  const c = PREVIEW_COLORS[background];
  return { background: c.page ?? "transparent", color: c.text, fontFamily };
}

/** Wrap a `toHtml` fragment in a standalone UTF-8 document. */
export function wrapHtmlDocument(inner: string, style: HtmlDocStyle): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>asciilab</title>
<style>
html,body{margin:0;background:${style.background}}
pre{font-family:${style.fontFamily};line-height:1.2;background:${style.background};color:${style.color};margin:0;padding:1rem}
</style>
</head>
<body>
${inner}
</body>
</html>
`;
}
