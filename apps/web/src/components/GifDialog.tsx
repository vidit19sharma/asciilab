import type { CellBuffer } from "@asciilab/engine";
import * as Dialog from "@radix-ui/react-dialog";
import {
  type JSX,
  lazy,
  type RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getFrame } from "../app/controller.ts";
import { currentTheme } from "../app/theme.ts";
import { ANIMATION_IDS, type AnimationId, availability } from "../export/gif/animations.ts";
import { gifCopy } from "../export/gif/copy.ts";
import { inksFor } from "../export/gif/palette.ts";
import { gifGridFits } from "../export/gif/plan.ts";
import {
  activeCells,
  activeColorMode,
  appStore,
  effectiveOptions,
  useAppStore,
} from "../state/store.ts";
import { GifChooser } from "./GifChooser.tsx";
import { GifStatus, gifDialogDeps, useGifExport } from "./GifExport.tsx";
import { previewCells } from "./GifPreview.tsx";
import { Button, labelClass } from "./ui/Button.tsx";
import { Segmented, type SegmentedOption } from "./ui/Segmented.tsx";

export { gifDialogDeps } from "./GifExport.tsx";

const Sheet = lazy(() => import("./ui/Sheet.tsx").then((m) => ({ default: m.Sheet })));

type Scale = "1" | "2";
const SCALES: readonly SegmentedOption<Scale>[] = [
  { value: "1", label: "1×" },
  { value: "2", label: "2×" },
];

export interface GifDialogProps {
  open: boolean;
  /** Phones: the bottom sheet instead of the centred dialog. */
  compact: boolean;
  onOpenChange(open: boolean): void;
  /** The control that opened the dialog, which gets focus back on close. */
  returnFocus: RefObject<HTMLElement | null>;
}

/** The GIF chooser: animation, size and Export GIF; Cancel, Escape or unmount stop an export. */
export function GifDialog(props: GifDialogProps): JSX.Element {
  const { open, compact } = props;
  const cells = useAppStore((s) => (open ? activeCells(s) : null));
  const colour = useAppStore((s) => activeColorMode(s) !== "none");
  const background = useAppStore((s) => effectiveOptions(s).background);
  const hasSource = gifDialogDeps.hasSource();
  const avail = (id: AnimationId) => availability(id, { colour, hasSource });
  const [picked, setPicked] = useState<AnimationId>("develop");
  // A pick that became unavailable (colour turned on, no photo) falls back to the first usable.
  const animation = avail(picked).ok
    ? picked
    : (ANIMATION_IDS.find((id) => avail(id).ok) ?? picked);
  const [scale, setScale] = useState<Scale>("1");
  const [variants, setVariants] = useState<CellBuffer[] | null>(null);
  const gif = useGifExport();
  const bodyRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const preview = useMemo(() => (cells === null ? null : previewCells(cells)), [cells]);
  const previewCols = preview?.cols ?? 0;
  const fits = cells === null || gifGridFits({ cols: cells.cols, rows: cells.rows });

  // Shimmer's tile needs real seed renders; the still shows until they land.
  useEffect(() => {
    const frame = getFrame();
    if (!open || !hasSource || frame === null || previewCols === 0) return;
    const ac = new AbortController();
    gifDialogDeps
      .renderVariants(frame, effectiveOptions(appStore.getState()), previewCols, ac.signal)
      .then((v) => {
        if (!ac.signal.aborted) setVariants(v);
      })
      .catch(() => undefined); // preview only: the still stays
    return () => {
      ac.abort();
      setVariants(null);
    };
  }, [open, hasSource, previewCols]);

  function setOpen(next: boolean): void {
    if (!next) gif.reset();
    props.onOpenChange(next);
  }

  function start(): void {
    cancelRef.current?.focus(); // Export disables while busy; Cancel is the live control
    void gif.start({ animation, scale: scale === "2" ? 2 : 1 }).then((done) => {
      if (done) setOpen(false);
    });
  }

  const busy = gif.state.kind === "busy";
  const size = compact ? "md" : "sm";
  const stretch = compact ? "flex-1" : "";
  const body = (
    <div ref={bodyRef} className="flex flex-col gap-5">
      <div inert={busy} className="flex flex-col gap-5">
        <GifChooser
          value={animation}
          onChange={setPicked}
          availability={avail}
          preview={preview}
          variants={variants}
          inks={inksFor(background, currentTheme())}
          colour={colour}
          running={open && !busy}
        />
        <div className="flex items-center justify-between gap-4">
          {/* The visible twin of the group's aria-label (`hideLabel`), kept out of the a11y tree. */}
          <span aria-hidden="true" className={labelClass}>
            {gifCopy.size}
          </span>
          <div className="w-36 shrink-0">
            <Segmented
              hideLabel
              label={gifCopy.size}
              value={scale}
              options={SCALES}
              onChange={(v: Scale) => setScale(v)}
            />
          </div>
        </div>
        {!fits && <p className="m-0 text-caption text-text-2">{gifCopy.reasons.size}</p>}
      </div>
      <div className={`flex gap-3 ${compact ? "flex-col" : "items-center"}`}>
        <GifStatus state={gif.state} />
        <div className="flex gap-2">
          <Button
            ref={cancelRef}
            size={size}
            className={stretch}
            onClick={() => {
              if (!gif.cancel()) setOpen(false);
            }}
          >
            {gifCopy.cancel}
          </Button>
          <Button
            variant="primary"
            size={size}
            className={stretch}
            disabled={busy || !fits}
            onClick={start}
          >
            {gifCopy.export}
          </Button>
        </div>
      </div>
    </div>
  );
  // Opening focuses the selected animation; closing returns to the control that opened it.
  const focusSelection = (e: Event): void => {
    e.preventDefault();
    bodyRef.current?.querySelector<HTMLElement>("[role='radio'][aria-checked='true']")?.focus();
  };
  const restoreFocus = (e: Event): void => {
    e.preventDefault();
    props.returnFocus.current?.focus();
  };

  if (compact) {
    return (
      <Suspense fallback={null}>
        <Sheet
          open={open}
          onOpenChange={setOpen}
          title={gifCopy.title}
          snapPoints={null}
          onOpenAutoFocus={focusSelection}
          onCloseAutoFocus={restoreFocus}
        >
          <div className="px-5 pt-2">{body}</div>
        </Sheet>
      </Suspense>
    );
  }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-40 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={focusSelection}
          onCloseAutoFocus={restoreFocus}
          className="anim-pop fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(calc(100vw-2rem),28rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-20 border border-line bg-surface p-5 text-text shadow-popover"
        >
          <Dialog.Title className="text-h3">{gifCopy.title}</Dialog.Title>
          {body}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
