import { createCellBuffer } from "@asciilab/engine";
import { afterEach, expect, test } from "vitest";
import { exportGif, gifDeps } from "../../../src/export/gif/client.ts";
import { inksFor } from "../../../src/export/gif/palette.ts";
import type { GifJob } from "../../../src/export/gif/run.ts";
import type { WorkerLike } from "../../../src/worker/client.ts";

const real = gifDeps.worker;
afterEach(() => {
  gifDeps.worker = real;
});

type FakeWorker = WorkerLike & { reply(data: unknown): void; terminated: boolean };

function fakeWorker(): FakeWorker {
  const w: FakeWorker = {
    onmessage: null,
    onerror: null,
    terminated: false,
    postMessage() {},
    terminate() {
      w.terminated = true;
    },
    reply(data) {
      w.onmessage?.(new MessageEvent("message", { data }));
    },
  };
  return w;
}

/** The client only posts the job; any valid job will do. */
const JOB: GifJob = {
  animation: "develop",
  colorMode: "none",
  grid: { cols: 1, rows: 1 },
  plan: { cellW: 1, cellH: 1, fontPx: 1, width: 1, height: 1 },
  variants: [createCellBuffer(1, 1)],
  atlas: new Map(),
  inks: inksFor("dark", "light"),
};

test("forwards progress, resolves the blob and terminates the worker", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const seen: number[] = [];
  const p = exportGif(JOB, {
    signal: new AbortController().signal,
    onProgress: (e) => seen.push(e.done),
  });
  w.reply({ type: "progress", done: 1, total: 2 });
  w.reply({ type: "done", blob: new Blob(["x"], { type: "image/gif" }) });
  expect((await p).type).toBe("image/gif");
  expect([seen, w.terminated]).toEqual([[1], true]);
});

test("abort terminates the worker and rejects with the abort reason", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const ac = new AbortController();
  const p = exportGif(JOB, { signal: ac.signal, onProgress: () => {} });
  ac.abort();
  await expect(p).rejects.toMatchObject({ name: "AbortError" });
  expect(w.terminated).toBe(true);
});

test("a worker error message rejects", async () => {
  const w = fakeWorker();
  gifDeps.worker = () => w;
  const p = exportGif(JOB, { signal: new AbortController().signal, onProgress: () => {} });
  w.reply({ type: "error", message: "boom" });
  await expect(p).rejects.toThrow("boom");
});
