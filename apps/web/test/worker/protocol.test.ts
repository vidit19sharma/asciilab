import { createCellBuffer, DEFAULT_OPTIONS, type Frame } from "@asciilab/engine";
import { expect, test } from "vitest";
import { isFromWorker, isToWorker, transferablesOf } from "../../src/worker/protocol.ts";

const frame: Frame = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

test("isToWorker accepts frame and options messages", () => {
  expect(isToWorker({ type: "frame", id: 1, frame, options: DEFAULT_OPTIONS })).toBe(true);
  expect(isToWorker({ type: "options", id: 2, options: DEFAULT_OPTIONS })).toBe(true);
});

test("isToWorker rejects malformed messages", () => {
  expect(isToWorker(null)).toBe(false);
  expect(isToWorker({ type: "frame", id: 1, options: DEFAULT_OPTIONS })).toBe(false);
  expect(isToWorker({ type: "frame", id: "1", frame, options: DEFAULT_OPTIONS })).toBe(false);
  expect(isToWorker({ type: "frame", id: 1, frame: { ...frame, data: [0] }, options: {} })).toBe(
    false,
  );
  expect(isToWorker({ type: "options", id: 1 })).toBe(false);
  expect(isToWorker({ type: "cells", id: 1, options: {} })).toBe(false);
});

test("isFromWorker accepts cells and error messages", () => {
  expect(isFromWorker({ type: "cells", id: 1, cells: createCellBuffer(2, 2), ms: 0 })).toBe(true);
  expect(isFromWorker({ type: "error", id: 1, message: "x", name: "RangeError" })).toBe(true);
});

test("isFromWorker rejects malformed messages", () => {
  expect(isFromWorker(undefined)).toBe(false);
  expect(isFromWorker({ type: "cells", id: 1, cells: createCellBuffer(2, 2) })).toBe(false);
  expect(isFromWorker({ type: "cells", id: 1, cells: { cols: 2, rows: 2 }, ms: 0 })).toBe(false);
  expect(isFromWorker({ type: "error", id: 1, message: "x" })).toBe(false);
});

test("transferablesOf a Frame returns its single buffer", () => {
  expect(transferablesOf(frame)).toEqual([frame.data.buffer]);
});

test("transferablesOf a CellBuffer returns four distinct buffers", () => {
  const cells = createCellBuffer(2, 2);
  const buffers = transferablesOf(cells);
  expect(buffers).toHaveLength(4);
  expect(new Set(buffers).size).toBe(4);
});

test("transferablesOf dedupes views sharing one buffer", () => {
  const shared = new ArrayBuffer(16);
  const cells = {
    cols: 1,
    rows: 1,
    glyphs: new Uint32Array(shared, 0, 1),
    fg: new Uint8Array(shared, 4, 3),
    bg: new Uint8Array(shared, 8, 3),
    flags: new Uint8Array(shared, 12, 1),
  };
  expect(transferablesOf(cells)).toEqual([shared]);
});
