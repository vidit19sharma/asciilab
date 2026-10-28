export type CopyResult = "ok" | "denied";

/** Any failure (no API, permission denied, insecure context) → "denied"; the caller shows the fallback. */
export async function copyText(text: string): Promise<CopyResult> {
  try {
    await navigator.clipboard.writeText(text);
    return "ok";
  } catch {
    return "denied";
  }
}

/** Rich copy (`text/html` + `text/plain`) where `ClipboardItem` exists, else plain text. */
export async function copyHtml(html: string, plain: string): Promise<CopyResult> {
  if (typeof ClipboardItem === "undefined") return copyText(plain);
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      }),
    ]);
    return "ok";
  } catch {
    return copyText(plain);
  }
}
