import { DEFAULT_OPTIONS, type Frame, type RenderOptions } from "@asciilab/engine";
import { expect, test } from "vitest";
import { createHandler } from "../../src/worker/handler.ts";
import type { FromWorker } from "../../src/worker/protocol.ts";

function redFrame(size: number): Frame {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 3] = 255;
  }
  return { width: size, height: size, data };
}

const opts = (patch: Partial<RenderOptions>): RenderOptions => ({ ...DEFAULT_OPTIONS, ...patch });

function cellsOf(reply: FromWorker) {
  if (reply.type !== "cells") throw new Error(`expected cells, got ${reply.message}`);
  return reply;
}

test("frame message renders to the requested grid", () => {
  const handler = createHandler();
  const reply = cellsOf(
    handler.handle({
      type: "frame",
      id: 7,
      frame: redFrame(16),
      options: opts({ cols: 8, cellAspect: 1 }),
    }),
  );
  expect(reply.id).toBe(7);
  expect([reply.cells.cols, reply.cells.rows]).toEqual([8, 8]);
  expect(reply.ms).toBeGreaterThanOrEqual(0);
});

test("options message re-renders the remembered frame", () => {
  const handler = createHandler();
  handler.handle({
    type: "frame",
    id: 1,
    frame: redFrame(16),
    options: opts({ cols: 8, cellAspect: 1 }),
  });
  const reply = cellsOf(
    handler.handle({ type: "options", id: 2, options: opts({ cols: 4, cellAspect: 1 }) }),
  );
  expect([reply.cells.cols, reply.cells.rows]).toEqual([4, 4]);
});

test("options before any frame is a StateError", () => {
  const reply = createHandler().handle({ type: "options", id: 3, options: DEFAULT_OPTIONS });
  expect(reply).toEqual({ type: "error", id: 3, name: "StateError", message: "No frame loaded" });
});

test("invalid options surface the engine RangeError", () => {
  const reply = createHandler().handle({
    type: "frame",
    id: 4,
    frame: redFrame(16),
    options: opts({ cols: 0 }),
  });
  if (reply.type !== "error") throw new Error("expected error");
  expect(reply.name).toBe("RangeError");
  expect(reply.message).toMatch(/^cols/);
});

test("remembers the frame even when its own render fails", () => {
  const handler = createHandler();
  const failed = handler.handle({
    type: "frame",
    id: 1,
    frame: redFrame(4),
    options: opts({ cols: 0 }),
  });
  if (failed.type !== "error") throw new Error("expected error");
  expect(failed.name).toBe("RangeError");
  const reply = handler.handle({ type: "options", id: 2, options: opts({ cols: 2 }) });
  expect(reply.type).toBe("cells");
});
