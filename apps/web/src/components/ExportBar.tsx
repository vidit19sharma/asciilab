import { toAnsi, toHtml, toText } from "@asciilab/engine";
import { type JSX, useEffect, useState } from "react";
import { copyHtml, copyText } from "../export/clipboard.ts";
import { documentStyle, wrapHtmlDocument } from "../export/html.ts";
import { FONT_STACKS } from "../lib/measureFont.ts";
import {
  activeCells,
  activeColorMode,
  appStore,
  effectiveOptions,
  useAppStore,
} from "../state/store.ts";
import { strings } from "../strings.ts";
import { CopyFallbackDialog } from "./CopyFallbackDialog.tsx";
import { DownloadMenu } from "./DownloadMenu.tsx";
import { buttonClass } from "./OutputPane.tsx";

const FLASH_MS = 1500;

export function ExportBar(): JSX.Element {
  const ready = useAppStore((s) => activeCells(s) !== null);
  // A /text banner lives only in this tab's state, so a link to it would not reproduce it.
  const shareable = useAppStore((s) => s.tab === "image");
  const flash = useAppStore((s) => s.flash);
  const [fallback, setFallback] = useState<string | null>(null);

  useEffect(() => {
    if (flash === null) return;
    const id = setTimeout(() => appStore.getState().setRuntime({ flash: null }), FLASH_MS);
    return () => clearTimeout(id);
  }, [flash]);

  async function copy(kind: "text" | "ansi" | "html" | "link"): Promise<void> {
    const s = appStore.getState();
    const cells = activeCells(s);
    if (cells === null) return;
    const eff = effectiveOptions(s);
    const colorMode = activeColorMode(s);
    const plain = toText(cells);
    let payload = plain;
    let result: "ok" | "denied";
    switch (kind) {
      case "text":
        result = await copyText(plain);
        break;
      case "ansi":
        payload = toAnsi(cells, { depth: eff.colorDepth, colorMode });
        result = await copyText(payload);
        break;
      case "html": {
        const inner = toHtml(cells, { inline: true, colorMode });
        const doc = wrapHtmlDocument(
          inner,
          documentStyle(eff.background, FONT_STACKS[s.settings.font]),
        );
        result = await copyHtml(doc, plain);
        break;
      }
      case "link":
        payload = location.href;
        result = await copyText(payload);
        break;
      default: {
        const unreachable: never = kind;
        throw new Error(`unknown copy kind ${String(unreachable)}`);
      }
    }
    if (result === "denied") setFallback(payload);
    else
      s.setRuntime({ flash: kind === "link" ? strings.export.linkCopied : strings.export.copied });
  }

  return (
    <div
      role="toolbar"
      aria-label={strings.export.label}
      className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-line bg-surface"
    >
      <button
        type="button"
        disabled={!ready}
        className={buttonClass}
        id="copy-text"
        onClick={() => void copy("text")}
      >
        {strings.export.copyText}
      </button>
      <button
        type="button"
        disabled={!ready}
        className={buttonClass}
        id="copy-ansi"
        onClick={() => void copy("ansi")}
      >
        {strings.export.copyAnsi}
      </button>
      <button
        type="button"
        disabled={!ready}
        className={buttonClass}
        onClick={() => void copy("html")}
      >
        {strings.export.copyHtml}
      </button>
      <DownloadMenu disabled={!ready} />
      {shareable && (
        <button
          type="button"
          disabled={!ready}
          className={buttonClass}
          onClick={() => void copy("link")}
        >
          {strings.export.shareLink}
        </button>
      )}
      <span
        aria-live="polite"
        className="ml-auto font-mono text-[11px] uppercase tracking-[0.08em] text-accent"
      >
        {flash}
      </span>
      <CopyFallbackDialog text={fallback} onClose={() => setFallback(null)} />
    </div>
  );
}
