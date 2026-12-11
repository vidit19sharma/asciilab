import { DEFAULT_OPTIONS } from "@asciilab/engine";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  capture,
  clear,
  deps,
  getFrame,
  getFrameVersion,
  getPixelsVersion,
  hasFrame,
  loadBlob,
  loadDemo,
  loadUrl,
  notifyPixels,
  resumeCamera,
  setMirror,
  startCamera,
  stopCamera,
  subscribeFrame,
  switchCamera,
} from "../../src/app/controller.ts";
import { DEMO_KEY } from "../../src/app/demoPick.ts";
import {
  type FrameSource,
  type OpenCamera,
  SourceError,
  type SourceInfo,
} from "../../src/sources/FrameSource.ts";
import { appStore, DEMO_LOOK } from "../../src/state/store.ts";
import { strings } from "../../src/strings.ts";

const real = { ...deps };

function fakeSource(info: Partial<SourceInfo> = {}): FrameSource & { disposed: number } {
  const full: SourceInfo = {
    name: "a.png",
    width: 4,
    height: 2,
    originalWidth: 4,
    originalHeight: 2,
    thumbnailUrl: null,
    ...info,
  };
  const frame = { width: full.width, height: full.height, data: new Uint8ClampedArray(32) };
  return {
    info: full,
    disposed: 0,
    current: () => frame,
    dispose() {
      this.disposed++;
    },
  };
}

beforeEach(() => {
  clear();
  sessionStorage.clear();
  appStore.getState().resetAll();
  appStore.getState().setRuntime({
    error: null,
    notice: null,
    demoLook: false,
    demoBackground: false,
    mirror: true,
  });
});
afterEach(() => Object.assign(deps, real));

test("loadBlob sets source info, frame and bumps the frame version", async () => {
  const src = fakeSource();
  deps.fromBlob = () => Promise.resolve(src);
  const before = getFrameVersion();
  await loadBlob(new Blob(), "a.png");
  expect(appStore.getState().source).toEqual(src.info);
  expect(getFrameVersion()).toBe(before + 1);
  expect(getFrame()).toBe(src.current());
  expect(appStore.getState().notice).toBeNull();
});

test("loadBlob sets the downscale notice when the original was larger", async () => {
  deps.fromBlob = () =>
    Promise.resolve(
      fakeSource({ width: 4096, height: 82, originalWidth: 5000, originalHeight: 100 }),
    );
  await loadBlob(new Blob(), "wide.png");
  expect(appStore.getState().notice).toBe(strings.notices.downscaled(5000, 100));
});

test("SourceError maps to its message; other failures map to the decode copy", async () => {
  deps.fromBlob = () => Promise.reject(new SourceError("too-large", strings.errors.tooLarge));
  await loadBlob(new Blob(), "big.png");
  expect(appStore.getState().error).toBe(strings.errors.tooLarge);
  deps.fromBlob = () => Promise.reject(new TypeError("boom"));
  await loadBlob(new Blob(), "x.png");
  expect(appStore.getState().error).toBe(strings.errors.decode("x.png"));
  expect(hasFrame()).toBe(false);
});

test("a newer load supersedes a slower one and the stale source is disposed", async () => {
  let resolveSlow: (s: FrameSource) => void = () => undefined;
  const slow = fakeSource({ name: "slow.png" });
  const fast = fakeSource({ name: "fast.png" });
  deps.fromBlob = () => new Promise((r) => (resolveSlow = r));
  const first = loadBlob(new Blob(), "slow.png");
  deps.fromBlob = () => Promise.resolve(fast);
  await loadBlob(new Blob(), "fast.png");
  resolveSlow(slow);
  await first;
  expect(appStore.getState().source?.name).toBe("fast.png");
  expect(slow.disposed).toBe(1);
});

test("clear() disposes the source and empties runtime state", async () => {
  const src = fakeSource();
  deps.fromBlob = () => Promise.resolve(src);
  await loadBlob(new Blob(), "a.png");
  clear();
  expect(src.disposed).toBe(1);
  expect(hasFrame()).toBe(false);
  expect(appStore.getState()).toMatchObject({ source: null, cells: null });
});

function serveDemo(): { urls: string[]; names: string[] } {
  const urls: string[] = [];
  const names: string[] = [];
  deps.fetch = (url) => {
    urls.push(url);
    return Promise.resolve(new Response(new Blob(["x"])));
  };
  deps.fromBlob = (_b, name) => {
    names.push(name);
    return Promise.resolve(fakeSource({ name }));
  };
  return { urls, names };
}

const look = (): { background: string; invert: boolean } => {
  const { background, invert } = appStore.getState().settings.options;
  return { background, invert };
};
const DEFAULT_LOOK = { background: DEFAULT_OPTIONS.background, invert: DEFAULT_OPTIONS.invert };

test("loadDemo(n) fetches /demo/n.png and decodes it as demo.png", async () => {
  const { urls, names } = serveDemo();
  await loadDemo(3);
  expect(urls).toEqual(["/demo/3.png"]);
  expect(names).toEqual(["demo.png"]);
});

test("loadDemo() fetches the session's pose", async () => {
  sessionStorage.setItem(DEMO_KEY, "4");
  const { urls } = serveDemo();
  await loadDemo();
  await loadDemo();
  expect(urls).toEqual(["/demo/4.png", "/demo/4.png"]);
});

test("the demo starts transparent + inverted, flagged as the demo's look", async () => {
  serveDemo();
  await loadDemo(1);
  expect(look()).toEqual(DEMO_LOOK);
  expect(appStore.getState().demoLook).toBe(true);
  expect(appStore.getState().demoBackground).toBe(true);
});

test("demo → user picks Light → an upload keeps Light and the demo's invert", async () => {
  serveDemo();
  await loadDemo(1);
  appStore.getState().setOptions({ background: "light" });
  expect(appStore.getState().demoLook).toBe(false);
  await loadBlob(new Blob(), "sample.png");
  expect(look()).toEqual({ background: "light", invert: true });
});

test("demo → Invert off → an upload restores the background, keeps invert off", async () => {
  serveDemo();
  await loadDemo(1);
  appStore.getState().setOptions({ invert: false });
  expect(appStore.getState().demoLook).toBe(false);
  expect(appStore.getState().demoBackground).toBe(true);
  await loadBlob(new Blob(), "sample.png");
  expect(look()).toEqual({ background: DEFAULT_OPTIONS.background, invert: false });
  expect(appStore.getState().demoBackground).toBe(false);
});

test.each([
  ["background", { background: "light" }],
  ["invert", { invert: true }],
] as const)("the demo keeps its look off when the URL or user set %s", async (_k, patch) => {
  serveDemo();
  appStore.getState().setOptions(patch);
  const before = look();
  await loadDemo(1);
  expect(look()).toEqual(before);
  expect(appStore.getState().demoLook).toBe(false);
});

test("a failed demo load leaves the look alone", async () => {
  deps.fetch = () => Promise.resolve(new Response(null, { status: 404 }));
  await loadDemo(2);
  expect(look()).toEqual(DEFAULT_LOOK);
  expect(appStore.getState().demoLook).toBe(false);
});

test("a dropped image after the untouched demo gets both defaults back", async () => {
  serveDemo();
  await loadDemo(1);
  await loadBlob(new Blob(), "mine.png");
  expect(look()).toEqual(DEFAULT_LOOK);
  expect(appStore.getState().demoLook).toBe(false);
});

test("Reset all restores the default look and keeps the demo image", async () => {
  serveDemo();
  await loadDemo(1);
  appStore.getState().resetAll();
  expect(look()).toEqual(DEFAULT_LOOK);
  expect(hasFrame()).toBe(true);
});

test("a demo fetch that rejects while offline reports the offline copy", async () => {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  deps.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
  await loadDemo(1);
  expect(appStore.getState().error).toBe(strings.errors.offline);
  onLine.mockRestore();
});

test("a demo fetch that rejects while online keeps the decode copy", async () => {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  deps.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
  await loadDemo(1);
  expect(appStore.getState().error).toBe(strings.errors.decode("demo.png"));
  onLine.mockRestore();
});

test("a URL load that fails while offline reports the offline copy, not the CORS copy", async () => {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  deps.fromUrl = () => Promise.reject(new SourceError("url", strings.errors.url));
  await loadUrl("https://example.com/a.png");
  expect(appStore.getState().error).toBe(strings.errors.offline);
  onLine.mockRestore();
});

test("a source change bumps both the frame and the pixels version", async () => {
  deps.fromBlob = () => Promise.resolve(fakeSource());
  const [frame, pixels] = [getFrameVersion(), getPixelsVersion()];
  await loadBlob(new Blob(), "a.png");
  expect([getFrameVersion(), getPixelsVersion()]).toEqual([frame + 1, pixels + 1]);
});

test("notifyPixels bumps only the pixels version and notifies frame subscribers", async () => {
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "a.png");
  const [frame, pixels] = [getFrameVersion(), getPixelsVersion()];
  const cb = vi.fn();
  const off = subscribeFrame(cb);
  notifyPixels();
  off();
  expect([getFrameVersion(), getPixelsVersion(), cb.mock.calls.length]).toEqual([
    frame,
    pixels + 1,
    1,
  ]);
});

function fakeLive(deviceId = "a", facing: "user" | "environment" | null = "user") {
  return Object.assign(fakeSource({ name: strings.camera.name }), {
    deviceId,
    deviceIds: ["a", "b"],
    facing,
    mirrored: [] as boolean[],
    setMirror(on: boolean) {
      this.mirrored.push(on);
    },
    snapshot: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
  });
}

test("startCamera goes requesting → live and opens with the store mirror", async () => {
  const cam = fakeLive();
  const opened: OpenCamera[] = [];
  deps.openCamera = (opts) => {
    opened.push(opts);
    return Promise.resolve(cam);
  };
  const started = startCamera();
  expect(appStore.getState().camera).toBe("requesting");
  await started;
  expect(appStore.getState()).toMatchObject({ camera: "live", cameraCount: 2, source: cam.info });
  expect(opened).toEqual([{ deviceId: null, mirror: true, onFrame: notifyPixels }]);
});

test("capture loads the snapshot as an image and stops the camera", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  const still = fakeSource({ name: strings.camera.name });
  const names: string[] = [];
  deps.fromBlob = (_blob, name) => {
    names.push(name);
    return Promise.resolve(still);
  };
  await capture();
  expect([appStore.getState().camera, cam.disposed, names]).toEqual([
    "captured",
    1,
    [strings.camera.name],
  ]);
  expect(getFrame()).toBe(still.current());
});

test("resumeCamera reopens the last device", async () => {
  deps.openCamera = () => Promise.resolve(fakeLive("b"));
  await startCamera();
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await capture();
  const ids: (string | null)[] = [];
  deps.openCamera = (opts) => {
    ids.push(opts.deviceId);
    return Promise.resolve(fakeLive("b"));
  };
  await resumeCamera();
  expect([ids, appStore.getState().camera]).toEqual([["b"], "live"]);
});

test("a denied camera keeps the image, shows the error and returns to off", async () => {
  const img = fakeSource();
  deps.fromBlob = () => Promise.resolve(img);
  await loadBlob(new Blob(), "a.png");
  deps.openCamera = () =>
    Promise.reject(new SourceError("camera-denied", strings.camera.errors.denied));
  await startCamera();
  expect(appStore.getState()).toMatchObject({
    camera: "off",
    error: strings.camera.errors.denied,
    source: img.info,
  });
  expect(getFrame()).toBe(img.current());
});

test("loading a file while live stops the camera", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "b.png");
  expect([cam.disposed, appStore.getState().camera]).toEqual([1, "off"]);
});

test("switchCamera stops the old stream before opening the next and mirrors by facing", async () => {
  const front = fakeLive("a", "user");
  const back = fakeLive("b", "environment");
  const order: string[] = [];
  deps.openCamera = (opts) => {
    order.push(`${opts.deviceId}:${front.disposed}`);
    return Promise.resolve(opts.deviceId === "b" ? back : front);
  };
  await startCamera();
  await switchCamera();
  expect(order).toEqual(["null:0", "b:1"]);
  expect([appStore.getState().mirror, back.mirrored]).toEqual([false, [false]]);
});

test("setMirror updates the store and the live source", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  setMirror(false);
  expect([appStore.getState().mirror, cam.mirrored]).toEqual([false, [false]]);
});

test("stopCamera clears a live source and leaves an image alone", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  stopCamera();
  expect([cam.disposed, appStore.getState().camera, hasFrame()]).toEqual([1, "off", false]);
  deps.fromBlob = () => Promise.resolve(fakeSource());
  await loadBlob(new Blob(), "a.png");
  stopCamera();
  expect(hasFrame()).toBe(true);
});

test("stopCamera while permission is pending disposes the camera once it opens", async () => {
  const cam = fakeLive();
  let open: (s: typeof cam) => void = () => undefined;
  deps.openCamera = () => new Promise((resolve) => (open = resolve));
  const started = startCamera();
  stopCamera();
  open(cam);
  await started;
  expect([cam.disposed, hasFrame(), appStore.getState().camera]).toEqual([1, false, "off"]);
});

test("stopCamera while permission is pending keeps the image already showing", async () => {
  const img = fakeSource();
  deps.fromBlob = () => Promise.resolve(img);
  await loadBlob(new Blob(), "a.png");
  const cam = fakeLive();
  let open: (s: typeof cam) => void = () => undefined;
  deps.openCamera = () => new Promise((resolve) => (open = resolve));
  const started = startCamera();
  stopCamera();
  expect(appStore.getState()).toMatchObject({ camera: "off", status: "idle", source: img.info });
  open(cam);
  await started;
  expect([cam.disposed, img.disposed, appStore.getState().camera]).toEqual([1, 0, "off"]);
  expect(getFrame()).toBe(img.current());
});

test("a capture that fails to decode stops the frozen camera and keeps the error", async () => {
  const cam = fakeLive();
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  deps.fromBlob = () => Promise.reject(new Error("decode"));
  await capture();
  expect([cam.disposed > 0, hasFrame()]).toEqual([true, false]);
  expect(appStore.getState()).toMatchObject({
    camera: "off",
    status: "error",
    error: strings.errors.decode(strings.camera.name),
  });
});

test("a camera switch that fails to open stops the old camera and keeps the error", async () => {
  const cam = fakeLive("a");
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  deps.openCamera = () =>
    Promise.reject(new SourceError("camera-busy", strings.camera.errors.busy));
  await switchCamera();
  expect([cam.disposed > 0, hasFrame()]).toEqual([true, false]);
  expect(appStore.getState()).toMatchObject({
    camera: "off",
    status: "error",
    error: strings.camera.errors.busy,
  });
});

test("stopping the camera during a slow snapshot drops the late capture", async () => {
  let shoot: (b: Blob) => void = () => undefined;
  const cam = Object.assign(fakeLive(), {
    snapshot: () => new Promise<Blob>((resolve) => (shoot = resolve)),
  });
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  const still = fakeSource({ name: strings.camera.name });
  deps.fromBlob = () => Promise.resolve(still);
  const captured = capture();
  stopCamera();
  shoot(new Blob(["png"]));
  await captured;
  expect([appStore.getState().camera, appStore.getState().source, cam.disposed]).toEqual([
    "off",
    null,
    1,
  ]);
  expect(hasFrame()).toBe(false);
});

test("a rejected snapshot stops the camera and shows the error", async () => {
  const cam = Object.assign(fakeLive(), {
    snapshot: () => Promise.reject(new Error("snapshot")),
  });
  deps.openCamera = () => Promise.resolve(cam);
  await startCamera();
  await capture();
  expect(cam.disposed).toBeGreaterThanOrEqual(1);
  expect(appStore.getState()).toMatchObject({
    camera: "off",
    status: "error",
    error: strings.errors.decode(strings.camera.name),
  });
});
