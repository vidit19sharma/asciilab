import { Pause, Play } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/Button.tsx";
import { ANIMATIONS } from "../export/gif/animations.ts";
import { gifCopy, gifReadout } from "../export/gif/copy.ts";
import { GIF_DELAY_CS } from "../export/gif/plan.ts";
import type { GifJob } from "../export/gif/run.ts";
import { crisp, fitScale, type PlayerTarget, PreviewPlayer } from "./player.ts";
import { useOnScreen, useTabVisible } from "./useOnScreen.ts";

const dpr = (): number => window.devicePixelRatio ?? 1;

/** Seam replaced in tests: happy-dom has no 2D canvas. */
export const viewerDeps: { target(canvas: HTMLCanvasElement): PlayerTarget | null } = {
  target: (canvas) => canvas.getContext("2d", { alpha: false }),
};

export interface AnimateViewerProps {
  /** The GIF to preview; null = nothing to show (`empty` says why). */
  readonly job: GifJob | null;
  /** The user's intent (Pause / Play); visibility gates it further. */
  readonly playing: boolean;
  onPlayingChange(next: boolean): void;
  readonly empty: string;
  /** Shimmer's seeds are rendering: the readout says so. */
  readonly preparing: boolean;
}

/**
 * The preview well: `job` composed onto a canvas at the GIF's pixel size, contain-fitted (≤ 2×,
 * enlargements snapped to whole device pixels).
 * Plays while ≥ 25 % of the well is on screen and the tab is visible; Pause / Play always shown.
 */
export function AnimateViewer(props: AnimateViewerProps): JSX.Element {
  const { job, playing } = props;
  const wellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<PreviewPlayer | null>(null);
  const [scale, setScale] = useState(1);
  const onScreen = useOnScreen(wellRef, 0.25);
  const tabVisible = useTabVisible();
  const run = playing && onScreen && tabVisible;
  // Where the clock resumes: the held frame after Pause, frame 0 after leaving the screen.
  const resume = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;

  // A new job (art, look, animation, Size): a fresh player; paused shows the middle frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    const target = canvas === null ? null : viewerDeps.target(canvas);
    if (job === null || canvas === null || target === null) {
      setPlayer(null);
      return;
    }
    canvas.width = job.plan.width;
    canvas.height = job.plan.height;
    const p = new PreviewPlayer(target, job);
    const from = playingRef.current ? 0 : Math.floor(p.frames / 2);
    p.draw(from);
    resume.current = from;
    setPlayer(p);
    return () => p.dispose();
  }, [job]);

  useEffect(() => {
    if (player === null || !run) return;
    let raf = 0;
    const tick = (t: number): void => {
      player.tick(t);
      raf = requestAnimationFrame(tick);
    };
    player.start(performance.now(), resume.current);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      resume.current = playingRef.current ? 0 : player.frame;
    };
  }, [player, run]);

  useEffect(() => {
    const well = wellRef.current;
    if (job === null || well === null || typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(() => {
      const pad = 2 * Number.parseFloat(getComputedStyle(well).paddingLeft);
      const box = { w: well.clientWidth - pad, h: well.clientHeight - pad };
      setScale(fitScale(box, { w: job.plan.width, h: job.plan.height }, 2, dpr()));
    });
    ro.observe(well);
    return () => ro.disconnect();
  }, [job]);

  const seconds =
    job === null ? 0 : Math.round((ANIMATIONS[job.animation].frames * GIF_DELAY_CS) / 100);
  return (
    <div className="flex min-w-0 flex-col">
      <div ref={wellRef} className="animate-well">
        {job === null ? (
          <p className="m-0 text-caption text-text-2">{props.empty}</p>
        ) : (
          // biome-ignore lint/a11y/noAriaHiddenOnFocusable: no tabindex; the readout carries the information
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="animate-frame"
            style={{
              width: job.plan.width * scale,
              height: job.plan.height * scale,
              imageRendering: crisp(scale, dpr()) ? "pixelated" : "auto",
            }}
          />
        )}
      </div>
      <div className="mt-2 flex min-h-9 items-center justify-between gap-3 pr-1 pl-2">
        <span className="text-readout text-text-2">
          {job === null
            ? ""
            : props.preparing
              ? gifCopy.preparing
              : gifReadout(job.plan.width, job.plan.height, seconds)}
        </span>
        <Button
          variant="ghost"
          disabled={job === null}
          aria-label={playing ? gifCopy.pauseLabel : gifCopy.playLabel}
          onClick={() => props.onPlayingChange(!playing)}
        >
          {playing ? (
            <Pause size={16} weight="bold" aria-hidden="true" />
          ) : (
            <Play size={16} weight="bold" aria-hidden="true" />
          )}
          {playing ? gifCopy.pause : gifCopy.play}
        </Button>
      </div>
    </div>
  );
}
