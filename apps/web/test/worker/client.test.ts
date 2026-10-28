import {
  createCellBuffer,
  DEFAULT_OPTIONS,
  type Frame,
  type RenderOptions,
} from "@asciilab/engine";
import { expect, test } from "vitest";
import {
  EngineClient,
  RenderError,
  WorkerCrashError,
  type WorkerLike,
} from "../../src/worker/client.ts";
import type { FromWorker, ToWorker } from "../../src/worker/protocol.ts";

class FakeWorker implements WorkerLike {
  readonly posted: { msg: ToWorker; transfer: Transferable[] }[] = [];
  terminated = false;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;

  postMessage(msg: unknown, transfer: Transferable[] = []): void {
    this.posted.push({ msg: structuredClone(msg, { transfer }) as ToWorker, transfer });
  }
  terminate(): void {
    this.terminated = true;
  }
  reply(msg: FromWorker): void {
    this.onmessage?.(new MessageEvent("message", { data: msg }));
  }
  crash(): void {
    this.onerror?.(new ErrorEvent("error"));
  }
  last(): ToWorker {
    const entry = this.posted.at(-1);
    if (!entry) throw new Error("nothing posted");
    return entry.msg;
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const client = new EngineClient(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w;
  });
  const current = (): FakeWorker => {
    const w = workers.at(-1);
    if (!w) throw new Error("no worker");
    return w;
  };
  return { client, workers, current };
}

const frame = (): Frame => ({ width: 2, height: 2, data: new Uint8ClampedArray(16).fill(9) });
const opts = (cols: number): RenderOptions => ({ ...DEFAULT_OPTIONS, cols });
const cells = (id: number): FromWorker => ({
  type: "cells",
  id,
  cells: createCellBuffer(2, 2),
  ms: 1,
});

test("the worker is spawned when the client is constructed, before any render", () => {
  const { workers } = setup();
  expect(workers).toHaveLength(1);
  expect(workers[0]?.posted).toHaveLength(0);
});

test("first render transfers a copy of the frame and leaves the caller's data intact", () => {
  const { client, current } = setup();
  const input = frame();
  void client.render(input, opts(2));
  const { msg, transfer } = current().posted[0] ?? { msg: null, transfer: [] };
  if (msg?.type !== "frame") throw new Error("expected frame message");
  expect(msg.frame.data).not.toBe(input.data);
  expect(transfer).toEqual([msg.frame.data.buffer]);
  expect(input.data.byteLength).toBe(16);
  expect(input.data[0]).toBe(9);
});

test("overlapping renders: the superseded one resolves null, the latest gets cells", async () => {
  const { client, current } = setup();
  const first = client.render(frame(), opts(2));
  const second = client.render(null, opts(3));
  const id = current().last().id;
  current().reply(cells(id));
  expect(await first).toBeNull();
  expect(await second).toMatchObject({ cols: 2, rows: 2 });
});

test("a reply with a stale id is ignored", async () => {
  const { client, current } = setup();
  void client.render(frame(), opts(2));
  const staleId = current().last().id;
  let settled = false;
  const latest = client.render(null, opts(3)).then((c) => {
    settled = true;
    return c;
  });
  current().reply(cells(staleId));
  await Promise.resolve();
  expect(settled).toBe(false);
  current().reply(cells(current().last().id));
  expect(await latest).not.toBeNull();
});

test("one crash: worker recreated, kept frame re-sent with current options, then resolves", async () => {
  const { client, workers, current } = setup();
  const pending = client.render(frame(), opts(2));
  void pending.catch(() => undefined);
  const next = client.render(null, opts(5));
  workers[0]?.crash();
  expect(workers).toHaveLength(2);
  expect(workers[0]?.terminated).toBe(true);
  const resent = current().last();
  if (resent.type !== "frame") throw new Error("expected frame resend");
  expect(resent.options.cols).toBe(5);
  expect(Array.from(resent.frame.data)).toEqual(Array.from(frame().data));
  current().reply(cells(resent.id));
  expect(await next).toMatchObject({ cols: 2 });
});

test("two crashes in one request reject WorkerCrashError", async () => {
  const { client, current } = setup();
  const pending = client.render(frame(), opts(2));
  current().crash();
  current().crash();
  await expect(pending).rejects.toBeInstanceOf(WorkerCrashError);
});

test("an error reply rejects RenderError carrying the engine error name", async () => {
  const { client, current } = setup();
  const pending = client.render(frame(), opts(0));
  current().reply({
    type: "error",
    id: current().last().id,
    name: "RangeError",
    message: "cols bad",
  });
  await expect(pending).rejects.toSatisfy(
    (e) => e instanceof RenderError && e.engineName === "RangeError" && e.message === "cols bad",
  );
});

test("render(null) before any frame rejects", async () => {
  const { client } = setup();
  await expect(client.render(null, opts(2))).rejects.toBeInstanceOf(RenderError);
});

test("dispose terminates the worker and rejects the pending render", async () => {
  const { client, current } = setup();
  const pending = client.render(frame(), opts(2));
  client.dispose();
  expect(current().terminated).toBe(true);
  await expect(pending).rejects.toBeInstanceOf(WorkerCrashError);
});
