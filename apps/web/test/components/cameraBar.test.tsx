import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { clear, deps, loadBlob } from "../../src/app/controller.ts";
import { SourcePanel } from "../../src/components/SourcePanel.tsx";
import { type FrameSource, type LiveSource, SourceError } from "../../src/sources/FrameSource.ts";
import { appStore } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const real = { ...deps };
let host: HTMLDivElement;
let root: Root;
let disposed: number;

function supportCamera(on: boolean): void {
  const value = on ? { getUserMedia: () => Promise.reject(new Error("unused")) } : undefined;
  Object.defineProperty(navigator, "mediaDevices", { value, configurable: true });
}

function still(name: string): FrameSource {
  return {
    info: { name, width: 4, height: 2, originalWidth: 4, originalHeight: 2, thumbnailUrl: null },
    current: () => ({ width: 4, height: 2, data: new Uint8ClampedArray(32) }),
    dispose: () => undefined,
  };
}

function fakeCamera(deviceIds: readonly string[] = ["a"]): void {
  const cam: LiveSource = {
    ...still(strings.camera.name),
    deviceId: "a",
    deviceIds,
    facing: "user",
    dispose: () => {
      disposed++;
    },
    setMirror: () => undefined,
    snapshot: () => Promise.resolve(new Blob()),
  };
  deps.openCamera = () => Promise.resolve(cam);
}

/** Accessible name: a short visible label may sit next to the full `aria-label`. */
const nameOf = (b: HTMLButtonElement): string => b.getAttribute("aria-label") ?? b.textContent;
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll("button")].find((b) => nameOf(b) === label);
const announced = (): string | null | undefined =>
  host.querySelector('[role="status"]')?.textContent;

async function click(label: string): Promise<void> {
  await act(async () => {
    button(label)?.click();
    await new Promise((r) => setTimeout(r, 0));
  });
}

function mount(): void {
  root = createRoot(host);
  act(() => root.render(<SourcePanel />));
}

beforeEach(() => {
  disposed = 0;
  clear();
  appStore.getState().setRuntime({ mirror: true, cameraCount: 0 });
  supportCamera(true);
  fakeCamera();
  deps.fromBlob = (_blob, name) => Promise.resolve(still(name));
  host = document.createElement("div");
  document.body.append(host);
  mount();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.assign(deps, real);
  supportCamera(false);
});

test("no camera button without getUserMedia (insecure context)", () => {
  act(() => root.unmount());
  supportCamera(false);
  mount();
  expect(button(strings.camera.use)).toBeUndefined();
});

test("Use camera goes live with Capture, a pressed Mirror and Stop, and no Switch for one camera", async () => {
  await click(strings.camera.use);
  expect(appStore.getState().camera).toBe("live");
  expect(button(strings.camera.capture)).toBeDefined();
  expect(button(strings.camera.mirror)?.getAttribute("aria-pressed")).toBe("true");
  expect(button(strings.camera.stop)).toBeDefined();
  expect([button(strings.camera.switch), button(strings.camera.use)]).toEqual([
    undefined,
    undefined,
  ]);
  expect(announced()).toBe(strings.camera.announce.live);
});

test("Switch camera shows with more than one camera; Mirror toggles off", async () => {
  fakeCamera(["a", "b"]);
  await click(strings.camera.use);
  expect(button(strings.camera.switch)).toBeDefined();
  // Icon-only below sm: the full label shows as a tooltip.
  expect([strings.camera.mirror, strings.camera.switch].map((n) => button(n)?.title)).toEqual([
    strings.camera.mirror,
    strings.camera.switch,
  ]);
  await click(strings.camera.mirror);
  expect(appStore.getState().mirror).toBe(false);
  expect(button(strings.camera.mirror)?.getAttribute("aria-pressed")).toBe("false");
});

test("Capture shows Resume camera and announces the capture", async () => {
  await click(strings.camera.use);
  await click(strings.camera.capture);
  expect([appStore.getState().camera, disposed]).toEqual(["captured", 1]);
  expect(button(strings.camera.resume)).toBeDefined();
  expect(announced()).toBe(strings.camera.announce.captured);
});

test("unmount and pagehide stop a live camera", async () => {
  await click(strings.camera.use);
  act(() => window.dispatchEvent(new Event("pagehide")));
  expect([disposed, appStore.getState().camera]).toEqual([1, "off"]);
  await click(strings.camera.use);
  act(() => root.unmount());
  mount(); // afterEach unmounts again
  expect(disposed).toBe(2);
});

test("while permission is pending: the privacy caption, Stop only, and the announcement", async () => {
  deps.openCamera = () => new Promise(() => undefined);
  await click(strings.camera.use);
  expect(appStore.getState().camera).toBe("requesting");
  expect(host.textContent).toContain(strings.camera.requesting);
  expect([
    button(strings.camera.capture)?.getAttribute("aria-disabled"),
    button(strings.camera.mirror)?.getAttribute("aria-disabled"),
    button(strings.camera.stop)?.hasAttribute("aria-disabled"),
  ]).toEqual(["true", "true", false]);
  expect(announced()).toBe(strings.camera.announce.requesting);
});

test("a denied camera brings back Use camera next to the image it kept, and says why", async () => {
  await act(() => loadBlob(new Blob(), "cat.png"));
  deps.openCamera = () =>
    Promise.reject(new SourceError("camera-denied", strings.camera.errors.denied));
  await click(strings.camera.use);
  expect(appStore.getState()).toMatchObject({ camera: "off", error: strings.camera.errors.denied });
  expect([button(strings.camera.use), button(strings.source.replace)]).not.toContain(undefined);
  expect(host.textContent).toContain(strings.camera.errors.denied);
  expect(announced()).toBe("");
});

test("Use camera hands focus to Capture, which ignores clicks until the camera is live", async () => {
  deps.openCamera = () => new Promise(() => undefined);
  button(strings.camera.use)?.focus();
  await click(strings.camera.use);
  expect(document.activeElement).toBe(button(strings.camera.capture));
  await click(strings.camera.capture);
  await click(strings.camera.mirror);
  expect([appStore.getState().camera, appStore.getState().mirror]).toEqual(["requesting", true]);
});

test("Stop hands focus back to Use camera, but a fresh mount never takes it", async () => {
  await click(strings.camera.use);
  button(strings.camera.stop)?.focus();
  await click(strings.camera.stop);
  expect(document.activeElement).toBe(button(strings.camera.use));

  await click(strings.camera.use);
  act(() => root.unmount()); // leaving the converter stops the camera
  mount();
  expect(document.activeElement).toBe(document.body);
});

test("Stop while permission is pending keeps the image and refocuses Use camera", async () => {
  await act(() => loadBlob(new Blob(), "cat.png"));
  deps.openCamera = () => new Promise(() => undefined);
  await click(strings.camera.use);
  button(strings.camera.stop)?.focus();
  await click(strings.camera.stop);
  expect(appStore.getState()).toMatchObject({ camera: "off", source: { name: "cat.png" } });
  expect(document.activeElement).toBe(button(strings.camera.use));
});

test("Capture hands focus to Resume camera only when it would otherwise be lost", async () => {
  await click(strings.camera.use);
  button(strings.camera.capture)?.focus();
  await click(strings.camera.capture);
  expect(document.activeElement).toBe(button(strings.camera.resume));

  const field = document.createElement("input");
  document.body.append(field);
  await click(strings.camera.resume);
  field.focus();
  await click(strings.camera.capture);
  expect(document.activeElement).toBe(field);
  field.remove();
});
