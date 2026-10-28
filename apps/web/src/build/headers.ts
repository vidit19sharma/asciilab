import { readFileSync } from "node:fs";
import type { Plugin } from "vite";

/** Parses Cloudflare Pages `_headers`: unindented path lines, indented `Name: value` lines. */
export function parseHeadersFile(text: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  let current: Record<string, string> | undefined;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === "" || raw.trim().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = {};
      out[raw.trim()] = current;
      continue;
    }
    const idx = raw.indexOf(":");
    if (current === undefined || idx === -1) continue;
    current[raw.slice(0, idx).trim()] = raw.slice(idx + 1).trim();
  }
  return out;
}

export function cspHeadersPlugin(headersPath: string): Plugin {
  const headers = (): Record<string, string> =>
    parseHeadersFile(readFileSync(headersPath, "utf8"))["/*"] ?? {};
  return {
    name: "asciilab-csp-headers",
    configureServer(server) {
      // Dev: @vitejs/plugin-react injects an inline refresh preamble that `script-src 'self'`
      // would block, so the CSP is report-only there; preview enforces the real header.
      const h = Object.fromEntries(
        Object.entries(headers()).map(([k, v]) => [
          k.toLowerCase() === "content-security-policy" ? `${k}-Report-Only` : k,
          v,
        ]),
      );
      server.middlewares.use((_req, res, next) => {
        for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
        next();
      });
    },
    configurePreviewServer(server) {
      const h = headers();
      server.middlewares.use((_req, res, next) => {
        for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
        next();
      });
    },
  };
}
