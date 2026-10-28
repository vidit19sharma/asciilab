/** Source file name → lowercase `[a-z0-9-_]` base without extension; `asciilab` when empty. */
export function exportBaseName(sourceName: string | null): string {
  const stem = (sourceName ?? "").replace(/\.[^.]*$/, "");
  const base = stem
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base === "" ? "asciilab" : base;
}

export function exportFileName(base: string, ext: string): string {
  return `${base}-asciilab.${ext}`;
}
