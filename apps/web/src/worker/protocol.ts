import type { CellBuffer, Frame, RenderOptions } from "@asciilab/engine";

export interface FrameMessage {
  type: "frame";
  id: number;
  frame: Frame;
  options: RenderOptions;
}
export interface OptionsMessage {
  type: "options";
  id: number;
  options: RenderOptions;
}
export type ToWorker = FrameMessage | OptionsMessage;

export interface CellsMessage {
  type: "cells";
  id: number;
  cells: CellBuffer;
  ms: number;
}
/** `name` is the thrown error's name, e.g. "RangeError" or "StateError". */
export interface ErrorMessage {
  type: "error";
  id: number;
  message: string;
  name: string;
}
export type FromWorker = CellsMessage | ErrorMessage;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

const isFrame = (x: unknown): x is Frame =>
  isRecord(x) &&
  typeof x.width === "number" &&
  typeof x.height === "number" &&
  x.data instanceof Uint8ClampedArray;

const isCellBuffer = (x: unknown): x is CellBuffer =>
  isRecord(x) &&
  typeof x.cols === "number" &&
  typeof x.rows === "number" &&
  x.glyphs instanceof Uint32Array &&
  x.fg instanceof Uint8Array &&
  x.bg instanceof Uint8Array &&
  x.flags instanceof Uint8Array;

/** Options are validated by the engine (`resolveOptions`); here only their shape as an object. */
export function isToWorker(x: unknown): x is ToWorker {
  if (!isRecord(x) || typeof x.id !== "number" || !isRecord(x.options)) return false;
  return x.type === "options" || (x.type === "frame" && isFrame(x.frame));
}

export function isFromWorker(x: unknown): x is FromWorker {
  if (!isRecord(x) || typeof x.id !== "number") return false;
  if (x.type === "cells") return typeof x.ms === "number" && isCellBuffer(x.cells);
  return x.type === "error" && typeof x.message === "string" && typeof x.name === "string";
}

/** Distinct underlying ArrayBuffers of a Frame or CellBuffer, for the postMessage transfer list. */
export function transferablesOf(x: Frame | CellBuffer): ArrayBuffer[] {
  const views = "data" in x ? [x.data] : [x.glyphs, x.fg, x.bg, x.flags];
  const buffers = new Set<ArrayBuffer>();
  for (const view of views) if (view.buffer instanceof ArrayBuffer) buffers.add(view.buffer);
  return [...buffers];
}
