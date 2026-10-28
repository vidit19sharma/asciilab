import { type Frame, render } from "@asciilab/engine";
import type { FromWorker, ToWorker } from "./protocol.ts";

export interface Handler {
  handle(msg: ToWorker): FromWorker;
}

/** Pure message handler (no `self`): remembers the last frame so options-only requests re-render it. */
export function createHandler(renderFn: typeof render = render): Handler {
  let frame: Frame | null = null;
  return {
    handle(msg) {
      switch (msg.type) {
        case "frame":
          frame = msg.frame;
          break;
        case "options":
          break;
        default: {
          const unreachable: never = msg;
          return unreachable;
        }
      }
      if (frame === null) {
        return { type: "error", id: msg.id, name: "StateError", message: "No frame loaded" };
      }
      try {
        const start = performance.now();
        const cells = renderFn(frame, msg.options);
        return { type: "cells", id: msg.id, cells, ms: performance.now() - start };
      } catch (err) {
        const { name, message } = err instanceof Error ? err : new Error(String(err));
        return { type: "error", id: msg.id, name, message };
      }
    },
  };
}
