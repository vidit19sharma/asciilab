import { Aperture, Camera, CameraRotate, FlipHorizontal, Stop } from "@phosphor-icons/react";
import { type JSX, type RefObject, useEffect, useRef } from "react";
import {
  capture,
  resumeCamera,
  setMirror,
  startCamera,
  stopCamera,
  switchCamera,
} from "../app/controller.ts";
import { type CameraPhase, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button, iconOnlyBelowSm, ResponsiveLabel } from "./ui/Button.tsx";

/** Absent on insecure (http:) origins and old browsers: the camera button is not rendered.
 * Lives here, not in controller.ts, so `getUserMedia` stays out of the entry chunk (D5). */
export function cameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

const ICON = { size: 16, weight: "bold", "aria-hidden": true } as const;

/** The button that takes keyboard focus when a phase change removes the focused one. */
const FOCUS: Record<CameraPhase, string> = {
  off: "use",
  requesting: "capture",
  live: "capture",
  captured: "resume",
};

/** Focus follows the camera controls (Use camera → Capture → Resume camera, Stop → Use camera)
 * only when it would otherwise fall to <body>: never on first render, never away from elsewhere. */
export function useCameraFocus(scope: RefObject<HTMLElement | null>): void {
  const phase = useAppStore((s) => s.camera);
  const prev = useRef(phase);
  useEffect(() => {
    if (prev.current === phase) return;
    prev.current = phase;
    if (document.activeElement !== document.body) return;
    scope.current?.querySelector<HTMLElement>(`[data-camera-focus="${FOCUS[phase]}"]`)?.focus();
  }, [phase, scope]);
}

const CAMERA_ERRORS: ReadonlySet<string> = new Set(Object.values(strings.camera.errors));

/** The camera failed to start: the strip repeats why (the status line keeps the alert). */
export function useCameraError(): string | null {
  return useAppStore((s) =>
    s.status === "error" && s.error !== null && CAMERA_ERRORS.has(s.error) ? s.error : null,
  );
}

/** "Use camera" (off) or "Resume camera" (captured); nothing while a camera is on or unsupported. */
export function CameraButton(): JSX.Element | null {
  const phase = useAppStore((s) => s.camera);
  if (!cameraSupported()) return null;
  switch (phase) {
    case "off":
      return (
        <Button
          aria-label={strings.camera.use}
          data-camera-focus={FOCUS.off}
          onClick={() => void startCamera()}
        >
          <Camera {...ICON} />
          <ResponsiveLabel short={strings.camera.useShort} full={strings.camera.use} />
        </Button>
      );
    case "captured":
      return (
        <Button
          aria-label={strings.camera.resume}
          data-camera-focus={FOCUS.captured}
          onClick={() => void resumeCamera()}
        >
          <Camera {...ICON} />
          <ResponsiveLabel short={strings.camera.resumeShort} full={strings.camera.resume} />
        </Button>
      );
    case "requesting":
    case "live":
      return null;
  }
}

/** The source strip while the camera is requesting or live. Capture, Mirror and Switch stay
 * focusable while permission is pending (`aria-disabled`, clicks ignored) so focus can wait there. */
export function CameraStrip(): JSX.Element {
  const source = useAppStore((s) => s.source);
  const live = useAppStore((s) => s.camera === "live");
  const mirror = useAppStore((s) => s.mirror);
  const many = useAppStore((s) => s.cameraCount > 1);
  const whenLive = (act: () => void) => (): void => {
    if (live) act();
  };
  return (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-10 bg-surface-2 text-text-2">
        <Camera size={24} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 basis-40 flex-col">
        <p className="truncate text-label text-text">
          {live ? strings.camera.live : strings.camera.use}
        </p>
        {live && source !== null ? (
          <p className="truncate text-readout text-text-2">
            {strings.source.size(source.width, source.height)}
          </p>
        ) : (
          <p className="truncate text-caption text-text-2" title={strings.camera.requesting}>
            {strings.camera.requesting}
          </p>
        )}
      </div>
      <div key="camera" className="flex flex-wrap items-center gap-1">
        <Button
          variant="primary"
          aria-disabled={!live}
          data-camera-focus={FOCUS.live}
          onClick={whenLive(() => void capture())}
        >
          <Aperture {...ICON} />
          {strings.camera.capture}
        </Button>
        <Button
          variant="ghost"
          aria-label={strings.camera.mirror}
          title={strings.camera.mirror}
          aria-pressed={mirror}
          aria-disabled={!live}
          onClick={whenLive(() => setMirror(!mirror))}
          className={`${iconOnlyBelowSm} ${live ? "aria-pressed:bg-accent-soft aria-pressed:text-text" : ""}`}
        >
          <FlipHorizontal {...ICON} />
          <span className="max-sm:hidden">{strings.camera.mirror}</span>
        </Button>
        {many && (
          <Button
            variant="ghost"
            aria-label={strings.camera.switch}
            title={strings.camera.switch}
            aria-disabled={!live}
            onClick={whenLive(() => void switchCamera())}
            className={iconOnlyBelowSm}
          >
            <CameraRotate {...ICON} />
            <span className="max-sm:hidden">{strings.camera.switch}</span>
          </Button>
        )}
        <Button variant="ghost" aria-label={strings.camera.stop} onClick={stopCamera}>
          <Stop {...ICON} />
          <ResponsiveLabel short={strings.camera.stopShort} full={strings.camera.stop} />
        </Button>
      </div>
    </>
  );
}

/** Phase changes only (spec §7); the per-frame readout is silenced in StatusLine while live. */
export function CameraAnnouncer(): JSX.Element {
  const phase = useAppStore((s) => s.camera);
  return (
    <div role="status" className="sr-only">
      {phase === "off" ? "" : strings.camera.announce[phase]}
    </div>
  );
}

/** Tracks stop when the converter unmounts (route change) or the page is hidden for good. */
export function useStopCameraOnLeave(): void {
  useEffect(() => {
    window.addEventListener("pagehide", stopCamera);
    return () => {
      window.removeEventListener("pagehide", stopCamera);
      stopCamera();
    };
  }, []);
}
