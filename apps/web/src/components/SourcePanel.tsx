import { type JSX, useEffect, useRef, useState } from "react";
import { clear, loadBlob, loadUrl } from "../app/controller.ts";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Dropzone } from "./Dropzone.tsx";
import { buttonClass } from "./OutputPane.tsx";

const TEXT_INPUTS = new Set(["text", "url", "search", "email", "password", "number"]);

function isTyping(el: Element | null): boolean {
  if (el === null) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  if (el instanceof HTMLInputElement) return TEXT_INPUTS.has(el.type);
  return el.tagName === "TEXTAREA";
}

function asHttpUrl(text: string): string | null {
  try {
    const url = new URL(text.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Window-level paste: an image item loads as a file; an http(s) URL loads by URL. */
function usePasteToLoad(): void {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent): void => {
      if (isTyping(document.activeElement) || e.clipboardData === null) return;
      for (const item of e.clipboardData.items) {
        const file =
          item.kind === "file" && item.type.startsWith("image/") ? item.getAsFile() : null;
        if (file !== null) {
          e.preventDefault();
          void loadBlob(file, "pasted-image.png");
          return;
        }
      }
      const url = asHttpUrl(e.clipboardData.getData("text/plain"));
      if (url !== null) {
        e.preventDefault();
        void loadUrl(url);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);
}

export function SourcePanel(): JSX.Element {
  const source = useAppStore((s) => s.source);
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  usePasteToLoad();
  const pick = (): void => inputRef.current?.click();
  const downscaled = source !== null && source.width !== source.originalWidth;

  return (
    <Dropzone
      label={strings.source.heading}
      onFile={(f) => void loadBlob(f, f.name)}
      inputRef={inputRef}
    >
      <h2 className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
        {strings.source.heading}
      </h2>
      {/* Both states share one height (the loaded layout: h-40 thumbnail + 3 rows) so the demo
          load does not shift the page. */}
      {source === null ? (
        <button
          type="button"
          onClick={pick}
          aria-label={strings.source.dropzone}
          className="flex flex-col items-center justify-center gap-2 h-62 px-3 border border-dashed border-line-strong rounded-sm text-sm text-muted hover:text-text"
        >
          <span>{strings.source.dropHint}</span>
          <span className="font-mono text-[11px]">{strings.source.formats}</span>
        </button>
      ) : (
        <div className="flex flex-col gap-2 h-62">
          {source.thumbnailUrl !== null && (
            <img
              src={source.thumbnailUrl}
              alt=""
              width={source.originalWidth}
              height={source.originalHeight}
              className="h-40 w-full object-contain border border-line bg-bg"
            />
          )}
          <p className="font-mono text-xs text-text truncate" title={source.name}>
            {source.name}
          </p>
          <p className="font-mono text-xs text-muted">
            {strings.source.size(source.width, source.height)}
            {downscaled &&
              ` (${strings.source.original(source.originalWidth, source.originalHeight)})`}
          </p>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} onClick={pick}>
              {strings.source.replace}
            </button>
            <button type="button" className={buttonClass} onClick={clear}>
              {strings.source.clear}
            </button>
          </div>
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim() !== "") void loadUrl(url.trim());
        }}
      >
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.currentTarget.value)}
          aria-label={strings.source.urlLabel}
          placeholder={strings.source.urlPlaceholder}
          className="min-w-0 flex-1 h-8 px-2 font-mono text-xs bg-bg text-text border border-line rounded-sm hover:border-line-strong"
        />
        <button type="submit" className={buttonClass}>
          {strings.source.load}
        </button>
      </form>
    </Dropzone>
  );
}
