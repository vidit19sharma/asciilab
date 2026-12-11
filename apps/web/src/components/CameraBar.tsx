import { Aperture, Camera, CameraRotate, FlipHorizontal, Stop } from "@phosphor-icons/react";
import { type JSX, useEffect, useRef } from "react";
import {
  capture,
  resumeCamera,
  setMirror,
  startCamera,
  stopCamera,
  switchCamera,
} from "../app/controller.ts";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";

/** Absent on insecure (http:) origins and old browsers: the camera button is not rendered.
 * Lives here, not in controller.ts, so `getUserMedia` stays out of the entry chunk (D5). */
export function cameraSupported(): boolean {
  return (
    typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

const ICON = { size: 16, weight: "bold", "aria-hidden": true } as const;

/** Capture removed the focused bar: land keyboard focus here, unless focus is elsewhere already. */
function ResumeButton(): JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus();
  }, []);
  return (
    <Button ref={ref} onClick={() => void resumeCamera()}>
      <Camera {...ICON} />
      {strings.camera.resume}
    </Button>
  );
}

/** "Use camera" (off) or "Resume camera" (captured); nothing while a camera is on or unsupported. */
export function CameraButton(): JSX.Element | null {
  const phase = useAppStore((s) => s.camera);
  if (!cameraSupported()) return null;
  switch (phase) {
    case "off":
      return (
        <Button onClick={() => void startCamera()}>
          <Camera {...ICON} />
          {strings.camera.use}
        </Button>
      );
    case "captured":
      return <ResumeButton />;
    case "requesting":
    case "live":
      return null;
  }
}

/** The source strip while the camera is requesting or live. */
export function CameraStrip(): JSX.Element {
  const source = useAppStore((s) => s.source);
  const live = useAppStore((s) => s.camera === "live");
  const mirror = useAppStore((s) => s.mirror);
  const many = useAppStore((s) => s.cameraCount > 1);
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
          <p className="text-caption text-text-2">{strings.camera.requesting}</p>
        )}
      </div>
      <div key="camera" className="flex flex-wrap items-center gap-1">
        <Button variant="primary" disabled={!live} onClick={() => void capture()}>
          <Aperture {...ICON} />
          {strings.camera.capture}
        </Button>
        <Button
          variant="ghost"
          aria-pressed={mirror}
          disabled={!live}
          onClick={() => setMirror(!mirror)}
          className="aria-pressed:bg-accent-soft aria-pressed:text-text"
        >
          <FlipHorizontal {...ICON} />
          {strings.camera.mirror}
        </Button>
        {many && (
          <Button variant="ghost" disabled={!live} onClick={() => void switchCamera()}>
            <CameraRotate {...ICON} />
            {strings.camera.switch}
          </Button>
        )}
        <Button variant="ghost" onClick={stopCamera}>
          <Stop {...ICON} />
          {strings.camera.stop}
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
