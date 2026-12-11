import { WarningCircle } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef, useState } from "react";
import { getFrame, hasFrame } from "../app/controller.ts";
import { downloadBlob } from "../export/download.ts";
import type { AnimationId } from "../export/gif/animations.ts";
import { exportGif } from "../export/gif/client.ts";
import { buildGifJob, gifFileName } from "../export/gif/job.ts";
import { renderVariants } from "../export/gif/variants.ts";
import { appStore, effectiveOptions } from "../state/store.ts";
import { strings } from "../strings.ts";

/** Seams replaced in tests (happy-dom has no worker, canvas, engine or downloads). */
export const gifDialogDeps: {
  hasSource(): boolean;
  renderVariants: typeof renderVariants;
  buildJob: typeof buildGifJob;
  exportGif: typeof exportGif;
  download: typeof downloadBlob;
} = {
  hasSource: () => appStore.getState().tab !== "text" && hasFrame(),
  renderVariants,
  buildJob: buildGifJob,
  exportGif,
  download: downloadBlob,
};

export type GifExportState =
  | { readonly kind: "idle" | "cancelled" | "failed" }
  | { readonly kind: "busy"; readonly pct: number };

const IDLE: GifExportState = { kind: "idle" };
const STATUS: Readonly<Record<GifExportState["kind"], string>> = {
  idle: "",
  busy: strings.gif.making,
  cancelled: strings.gif.cancelled,
  failed: strings.gif.failed,
};

export interface GifExport {
  readonly state: GifExportState;
  /** Makes and downloads the GIF; true once it downloaded, false if cancelled or failed. */
  start(choice: { readonly animation: AnimationId; readonly scale: 1 | 2 }): Promise<boolean>;
  /** Stops a running export (its worker is terminated); false when none was running. */
  cancel(): boolean;
  /** Stops any export and clears the outcome, for a closed dialog. */
  reset(): void;
}

/** One export at a time, from the current result; unmounting aborts it. */
export function useGifExport(): GifExport {
  const [state, setState] = useState<GifExportState>(IDLE);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  function stop(): void {
    abortRef.current?.abort();
    abortRef.current = null;
  }

  async function start(choice: Parameters<GifExport["start"]>[0]): Promise<boolean> {
    stop();
    const ac = new AbortController();
    abortRef.current = ac;
    setState({ kind: "busy", pct: 0 });
    try {
      const s = appStore.getState();
      const frame = getFrame();
      const opts = effectiveOptions(s);
      const seeds =
        choice.animation === "shimmer" && frame !== null
          ? await gifDialogDeps.renderVariants(frame, opts, opts.cols)
          : null;
      ac.signal.throwIfAborted();
      const job = gifDialogDeps.buildJob(s, { ...choice, variants: seeds });
      if (job === null) throw new Error("nothing to export");
      const blob = await gifDialogDeps.exportGif(job, {
        signal: ac.signal,
        onProgress: (p) => {
          if (abortRef.current === ac)
            setState({ kind: "busy", pct: Math.round((100 * p.done) / p.total) });
        },
      });
      ac.signal.throwIfAborted();
      gifDialogDeps.download(blob, gifFileName(choice.animation));
      const { celebrations, setRuntime } = appStore.getState();
      setRuntime({ flash: strings.gif.done, celebrations: celebrations + 1 });
      abortRef.current = null;
      setState(IDLE);
      return true;
    } catch (err) {
      if (ac.signal.aborted) return false; // cancel() or reset() already set the state
      if (import.meta.env.DEV) console.error(err);
      abortRef.current = null;
      setState({ kind: "failed" });
      return false;
    }
  }

  return {
    state,
    start,
    cancel() {
      if (abortRef.current === null) return false;
      stop();
      setState({ kind: "cancelled" });
      return true;
    },
    reset() {
      stop();
      setState(IDLE);
    },
  };
}

/** Polite status (it changes on start, cancel and failure only) over a reserved progress row. */
export function GifStatus(props: { state: GifExportState }): JSX.Element {
  const { state } = props;
  return (
    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
      <p
        aria-live="polite"
        className={`m-0 flex min-h-5 items-center gap-1.5 text-caption ${state.kind === "failed" ? "text-danger" : "text-text-2"}`}
      >
        {state.kind === "failed" && (
          <WarningCircle size={16} weight="bold" aria-hidden="true" className="shrink-0" />
        )}
        {STATUS[state.kind]}
      </p>
      <div className="h-1">
        {state.kind === "busy" && (
          <div
            role="progressbar"
            aria-label={strings.gif.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.pct}
            className="h-1 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full origin-left bg-accent transition-transform duration-120 ease-out"
              style={{ transform: `scaleX(${state.pct / 100})` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
