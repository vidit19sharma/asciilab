import { afterEach, beforeEach, expect, test } from "vitest";
import {
  type CameraCanvas,
  type CameraCtx,
  CameraSource,
  cameraDeps,
} from "../../src/sources/CameraSource.ts";
import { SourceError } from "../../src/sources/FrameSource.ts";

const real = { ...cameraDeps };
let ops: string[];
let rafCb: ((t: number) => void) | null;
let hidden: boolean;
let asked: MediaStreamConstraints[];
let track: { stops: number; stopped: boolean; stop(): void; getSettings(): MediaTrackSettings };
let signals: number;

function withStream(settings: MediaTrackSettings = { deviceId: "a", facingMode: "user" }): void {
  track = {
    stops: 0,
    stopped: false,
    stop() {
      this.stops++;
      this.stopped = true;
    },
    getSettings: () => settings,
  };
  // A real MediaStream has 20+ members; the source only calls these two.
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  cameraDeps.getUserMedia = (c) => {
    asked.push(c);
    return Promise.resolve(stream);
  };
}

beforeEach(() => {
  ops = [];
  rafCb = null;
  hidden = false;
  asked = [];
  signals = 0;
  withStream();
  const ctx: CameraCtx = {
    setTransform: (a, _b, _c, _d, e) => ops.push(`t${a},${e}`),
    drawImage: (_v, _x, _y, w, h) => ops.push(`d${w}x${h}`),
    getImageData: (_x, _y, w, h) => {
      ops.push("g");
      return { data: new Uint8ClampedArray(w * h * 4) };
    },
  };
  const canvas: CameraCanvas = {
    getContext: () => ctx,
    convertToBlob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
  };
  cameraDeps.makeCanvas = () => canvas;
  cameraDeps.makeVideo = () => {
    const v = document.createElement("video");
    // happy-dom's setter rejects non-MediaStream objects
    Object.defineProperty(v, "srcObject", { value: null, writable: true });
    Object.defineProperty(v, "videoWidth", { value: 1280 });
    Object.defineProperty(v, "videoHeight", { value: 720 });
    v.play = () => Promise.resolve();
    return v;
  };
  cameraDeps.enumerateDevices = () =>
    Promise.resolve([
      { kind: "videoinput", deviceId: "a" },
      { kind: "audioinput", deviceId: "m" },
      { kind: "videoinput", deviceId: "b" },
    ] as MediaDeviceInfo[]);
  cameraDeps.raf = (cb) => {
    rafCb = cb;
    return 1;
  };
  cameraDeps.cancelRaf = () => {
    rafCb = null;
  };
  cameraDeps.hidden = () => hidden;
});
afterEach(() => Object.assign(cameraDeps, real));

const open = (deviceId: string | null = null, mirror = true): Promise<CameraSource> =>
  CameraSource.open({ deviceId, mirror, onFrame: () => signals++ });

test("opens the user-facing camera at 1280×720 without audio, fitted to a 512 px long edge", async () => {
  const cam = await open();
  expect(asked).toEqual([
    { video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false },
  ]);
  expect(cam.info).toMatchObject({
    width: 512,
    height: 288,
    originalWidth: 512,
    originalHeight: 288,
  });
  expect([cam.deviceId, cam.deviceIds, cam.facing]).toEqual(["a", ["a", "b"], "user"]);
});

test("a chosen device is requested exactly", async () => {
  await open("b");
  expect(asked[0]?.video).toMatchObject({ deviceId: { exact: "b" } });
});

test("current() grabs on demand, mirrored until mirror is turned off", async () => {
  const cam = await open();
  ops = [];
  expect(cam.current()).toMatchObject({ width: 512, height: 288 });
  expect(ops).toEqual(["t-1,512", "d512x288", "g"]);
  cam.setMirror(false);
  ops = [];
  cam.current();
  expect(ops[0]).toBe("t1,0");
  expect(signals).toBe(1); // the mirror change asks for a render
});

test("the ticker signals at most every 30 ms and never while hidden", async () => {
  await open();
  for (const t of [100, 110, 129, 131, 170]) rafCb?.(t);
  expect(signals).toBe(3); // 100, 131, 170
  hidden = true;
  rafCb?.(500);
  expect(signals).toBe(3);
});

test.each([
  ["NotAllowedError", "camera-denied"],
  ["SecurityError", "camera-denied"],
  ["NotFoundError", "camera-missing"],
  ["OverconstrainedError", "camera-missing"],
  ["NotReadableError", "camera-busy"],
  ["AbortError", "camera-busy"],
])("getUserMedia %s maps to %s", async (name, kind) => {
  cameraDeps.getUserMedia = () => Promise.reject(new DOMException("x", name));
  await expect(open()).rejects.toMatchObject({ kind });
});

test("a failure after the stream opened stops its tracks", async () => {
  cameraDeps.makeVideo = () => {
    const v = document.createElement("video");
    // happy-dom's setter rejects non-MediaStream objects
    Object.defineProperty(v, "srcObject", { value: null, writable: true });
    v.play = () => Promise.reject(new DOMException("x", "NotReadableError"));
    return v;
  };
  const err = await open().catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SourceError);
  expect(track.stopped).toBe(true);
});

test("dispose stops the tracks and the ticker, is idempotent, and keeps the last frame", async () => {
  const cam = await open();
  const last = cam.current();
  cam.dispose();
  cam.dispose();
  ops = [];
  expect([track.stops, rafCb, cam.current(), ops]).toEqual([1, null, last, []]);
});

test("snapshot stops ticking and resolves to the canvas PNG", async () => {
  const cam = await open();
  const blob = await cam.snapshot();
  expect([blob.type, rafCb]).toEqual(["image/png", null]);
  cam.dispose();
});
