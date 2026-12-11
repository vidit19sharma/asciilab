import { ImageSquare, Link } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef, useState } from "react";
import { clear, loadBlob, loadDemo, loadUrl } from "../app/controller.ts";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import {
  CameraAnnouncer,
  CameraButton,
  CameraStrip,
  useCameraError,
  useCameraFocus,
  useStopCameraOnLeave,
} from "./CameraBar.tsx";
import { Button, IconButton, ResponsiveLabel } from "./ui/Button.tsx";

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

/** URL loader. Inline from 1024px (wrapping to its own row below 1536px); behind a toggle on phones. */
function UrlForm(props: { open: boolean }): JSX.Element {
  const [url, setUrl] = useState("");
  return (
    <form
      className={`${props.open ? "flex" : "hidden"} basis-full items-center gap-2 lg:flex 2xl:basis-auto`}
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim() !== "") void loadUrl(url.trim());
      }}
    >
      <label className="shrink-0 text-label text-text-2" htmlFor="image-url">
        {strings.source.urlLabel}
      </label>
      <input
        id="image-url"
        type="url"
        value={url}
        onChange={(e) => setUrl(e.currentTarget.value)}
        placeholder={strings.source.urlPlaceholder}
        className="h-9 min-w-0 flex-1 rounded-10 border border-control bg-bg px-3 font-mono text-[13px] text-text placeholder:text-text-2 transition-[border-color] duration-120 ease-out 2xl:w-60 2xl:flex-none hover:border-text-2"
      />
      <Button type="submit">{strings.source.load}</Button>
    </form>
  );
}

const strip =
  "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-14 border bg-surface p-2 transition-[border-color,background-color] duration-180 ease-out group-data-dragover/drop:border-accent group-data-dragover/drop:bg-accent-soft";

const linkIcon = <Link size={16} weight="bold" aria-hidden="true" />;

/** One line under the strip's title; replaces the size readout while it shows. */
function ErrorCaption(props: { text: string }): JSX.Element {
  return (
    <p className="truncate text-caption text-danger" title={props.text}>
      {props.text}
    </p>
  );
}

/** The source strip: what is loaded, how to replace it, and every way to load another image. */
export function SourcePanel(): JSX.Element {
  const source = useAppStore((s) => s.source);
  const sectionRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  usePasteToLoad();
  useStopCameraOnLeave();
  useCameraFocus(sectionRef);
  const cameraError = useCameraError();
  const cameraOn = useAppStore((s) => s.camera === "requesting" || s.camera === "live");
  const pick = (): void => inputRef.current?.click();
  const toggleUrl = (): void => setUrlOpen(!urlOpen);
  const downscaled = source !== null && source.width !== source.originalWidth;
  // Every state keeps the same footprint (64px desktop row, two rows on phones) so the demo
  // autoload and the camera do not shift the stage.
  const urlIconButton = (className: string): JSX.Element => (
    <IconButton
      label={strings.source.fromUrl}
      icon={linkIcon}
      size="sm"
      aria-expanded={urlOpen}
      onClick={toggleUrl}
      className={className}
    />
  );

  return (
    <section
      ref={sectionRef}
      aria-label={strings.source.heading}
      className={`${strip} ${source === null ? "border-dashed border-line-strong" : "border-line"}`}
    >
      <input
        ref={inputRef}
        id="file-input"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file !== undefined) void loadBlob(file, file.name);
          e.currentTarget.value = "";
        }}
      />
      {cameraOn ? (
        <CameraStrip />
      ) : source === null ? (
        <>
          <span className="grid size-12 shrink-0 place-items-center rounded-10 bg-surface-2 text-text-2">
            <ImageSquare size={24} aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 basis-32 flex-col">
            <p
              className={`text-label text-text ${cameraError === null ? "line-clamp-2" : "truncate"}`}
            >
              {strings.output.empty}
            </p>
            {cameraError !== null && <ErrorCaption text={cameraError} />}
          </div>
          {/* Keyed apart: reusing one node for both groups reports their swap as a layout shift. */}
          <div key="start" className="flex flex-wrap items-center gap-1">
            <Button
              variant="primary"
              aria-label={strings.output.loadDemo}
              onClick={() => void loadDemo()}
            >
              <ResponsiveLabel
                short={strings.output.loadDemoShort}
                full={strings.output.loadDemo}
              />
            </Button>
            <Button aria-label={strings.source.choose} onClick={pick}>
              <ResponsiveLabel short={strings.source.chooseShort} full={strings.source.choose} />
            </Button>
            <CameraButton />
            {urlIconButton("lg:hidden")}
          </div>
        </>
      ) : (
        <>
          <span className="checker size-12 shrink-0 overflow-hidden rounded-10 ring-1 ring-line">
            {source.thumbnailUrl !== null && (
              <img
                src={source.thumbnailUrl}
                alt=""
                width={source.originalWidth}
                height={source.originalHeight}
                className="size-full object-cover"
              />
            )}
          </span>
          <div className="flex min-w-0 flex-1 basis-32 flex-col">
            <p className="truncate text-label text-text" title={source.name}>
              {source.name}
            </p>
            {cameraError === null ? (
              <p className="truncate text-readout text-text-2">
                {strings.source.size(source.width, source.height)}
                {downscaled &&
                  ` (${strings.source.original(source.originalWidth, source.originalHeight)})`}
              </p>
            ) : (
              <ErrorCaption text={cameraError} />
            )}
          </div>
          <div key="loaded" className="flex flex-wrap items-center gap-1">
            <Button onClick={pick}>{strings.source.replace}</Button>
            <Button variant="ghost" onClick={clear}>
              {strings.source.clear}
            </Button>
            <CameraButton />
            {urlIconButton("sm:hidden")}
            <Button
              variant="ghost"
              aria-expanded={urlOpen}
              onClick={toggleUrl}
              className="max-sm:hidden lg:hidden"
            >
              {linkIcon}
              {strings.source.fromUrl}
            </Button>
          </div>
        </>
      )}
      <span aria-hidden="true" className="hidden h-8 w-px bg-line 2xl:block" />
      <CameraAnnouncer />
      <UrlForm open={urlOpen} />
    </section>
  );
}
