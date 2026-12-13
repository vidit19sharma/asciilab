import { toAnsi, toHtml, toText } from "@asciilab/engine";
import { Check, Copy, FilmStrip, Link } from "@phosphor-icons/react";
import { type JSX, type ReactNode, useEffect, useState } from "react";
import { preloadAnimate, revealAnimate } from "../animate/reveal.ts";
import { currentTheme } from "../app/theme.ts";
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
import { Button, ResponsiveLabel } from "./ui/Button.tsx";

const FLASH_MS = 1500;
/* The dock's file actions (GIF, Download) go square below `sm`: four labels do not fit 360 px. */
const DOCK_SQUARE = "max-sm:w-11 max-sm:flex-none max-sm:px-0!";

/**
 * Copy, download and link to the current art. `docked` (phones) moves the primary actions —
 * Copy text, Download, Animated GIF and the `dock` slot — into a translucent bar fixed to the
 * bottom edge.
 */
export function ExportBar(props: { docked?: boolean; dock?: ReactNode }): JSX.Element {
  const docked = props.docked === true;
  const ready = useAppStore((s) => activeCells(s) !== null);
  // A /text banner lives only in this tab's state, so a link to it would not reproduce it.
  const shareable = useAppStore((s) => s.tab === "image");
  const flash = useAppStore((s) => s.flash);
  // While the Animate section is on screen its sticky action row owns the bottom edge: the dock
  // slides away (index.css `.export-dock[data-away]`) and leaves the tab order.
  const away = useAppStore((s) => s.animateInView);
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
          documentStyle(eff.background, FONT_STACKS[s.settings.font], currentTheme()),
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
      s.setRuntime({
        flash: kind === "link" ? strings.export.linkCopied : strings.export.copied,
        celebrations: s.celebrations + 1,
      });
  }

  const copyTextButton = (
    <Button
      variant="primary"
      size={docked ? "md" : "sm"}
      disabled={!ready}
      id="copy-text"
      className={docked ? "flex-1 px-3!" : ""}
      onClick={() => void copy("text")}
    >
      <Copy size={16} weight="bold" aria-hidden="true" />
      {strings.export.copyText}
    </Button>
  );
  const gifButton = (
    <Button
      disabled={!ready}
      aria-label={strings.export.gif}
      size={docked ? "md" : "sm"}
      className={docked ? `flex-1 px-3! ${DOCK_SQUARE}` : ""}
      onPointerEnter={preloadAnimate}
      onFocus={preloadAnimate}
      onClick={revealAnimate}
    >
      <FilmStrip size={16} weight="bold" aria-hidden="true" className="max-sm:hidden" />
      <ResponsiveLabel short={strings.export.gifShort} full={strings.export.gif} />
    </Button>
  );
  const download = docked ? (
    <DownloadMenu
      disabled={!ready}
      onGif={revealAnimate}
      placement="above-start"
      size="md"
      iconOnlyBelowSm
      className={`flex-1 ${DOCK_SQUARE}`}
    />
  ) : (
    <DownloadMenu disabled={!ready} onGif={revealAnimate} />
  );

  return (
    <div
      role="toolbar"
      aria-label={strings.export.label}
      className="flex flex-wrap items-center gap-2 rounded-14 border border-line bg-surface p-2"
    >
      {/* Secondary actions lead; the primary (Copy text) trails, where the eye ends. */}
      <Button disabled={!ready} id="copy-ansi" onClick={() => void copy("ansi")}>
        {strings.export.copyAnsi}
      </Button>
      <Button disabled={!ready} onClick={() => void copy("html")}>
        {strings.export.copyHtml}
      </Button>
      {shareable && (
        <Button disabled={!ready} onClick={() => void copy("link")}>
          <Link size={16} weight="bold" aria-hidden="true" />
          {strings.export.shareLink}
        </Button>
      )}
      {!docked && gifButton}
      {!docked && download}
      {/* The status and the primary wrap as one unit, so a wrapped row keeps Copy text right. */}
      <div className="flex flex-1 items-center gap-2">
        <span
          aria-live="polite"
          className="inline-flex min-w-0 flex-1 items-center gap-1.5 px-1 text-caption text-success"
        >
          {flash !== null && <Check size={16} weight="bold" aria-hidden="true" />}
          {flash}
        </span>
        {!docked && copyTextButton}
      </div>
      {docked && (
        <div
          data-away={away ? "" : undefined}
          inert={away}
          className="export-dock material-bar fixed inset-x-0 bottom-0 z-30 flex gap-2 rounded-t-20 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {props.dock}
          {gifButton}
          {download}
          {copyTextButton}
        </div>
      )}
      <CopyFallbackDialog text={fallback} onClose={() => setFallback(null)} />
    </div>
  );
}
