import type { CellBuffer, Frame, RenderOptions } from "@asciilab/engine";
import { isFromWorker, transferablesOf } from "./protocol.ts";

export interface WorkerLike {
  postMessage(msg: unknown, transfer?: Transferable[]): void;
  terminate(): void;
  onmessage: ((e: MessageEvent) => void) | null;
  /** `ErrorEvent` (not `Event`) so a DOM `Worker` is assignable under strictFunctionTypes. */
  onerror: ((e: ErrorEvent) => void) | null;
}

/** The engine rejected the request; `engineName` is the engine error's name (e.g. "RangeError"). */
export class RenderError extends Error {
  readonly engineName: string;
  constructor(message: string, engineName: string) {
    super(message);
    this.name = "RenderError";
    this.engineName = engineName;
  }
}

export class WorkerCrashError extends Error {
  override name = "WorkerCrashError";
}

interface Pending {
  id: number;
  options: RenderOptions;
  retried: boolean;
  resolve(cells: CellBuffer | null): void;
  reject(err: Error): void;
}

const defaultFactory = (): WorkerLike =>
  new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });

/**
 * Latest-wins client: a new render() resolves the superseded promise with `null` immediately;
 * the stale reply is then dropped by id. The worker is created up front so its script downloads
 * while the first frame decodes; a crashed worker is recreated on the next send.
 */
export class EngineClient {
  readonly #factory: () => WorkerLike;
  #worker: WorkerLike | null = null;
  /** Client-side copy of the last frame, used to resend after a crash. */
  #frame: Frame | null = null;
  #workerHasFrame = false;
  #pending: Pending | null = null;
  #nextId = 0;

  constructor(factory: () => WorkerLike = defaultFactory) {
    this.#factory = factory;
    this.#ensureWorker();
  }

  render(frame: Frame | null, options: RenderOptions): Promise<CellBuffer | null> {
    if (frame === null && this.#frame === null) {
      return Promise.reject(new RenderError("No frame loaded", "StateError"));
    }
    if (frame !== null) {
      this.#frame = { width: frame.width, height: frame.height, data: frame.data.slice() };
      this.#workerHasFrame = false;
    }
    this.#pending?.resolve(null);
    return new Promise((resolve, reject) => {
      this.#pending = { id: ++this.#nextId, options, retried: false, resolve, reject };
      this.#send(this.#pending);
    });
  }

  dispose(): void {
    this.#teardown();
    this.#settle()?.reject(new WorkerCrashError("disposed"));
  }

  #send({ id, options }: Pending): void {
    const worker = this.#ensureWorker();
    const kept = this.#frame;
    if (this.#workerHasFrame || kept === null) {
      worker.postMessage({ type: "options", id, options });
      return;
    }
    // The kept copy stays here; the worker gets its own copy, transferred.
    const frame = { width: kept.width, height: kept.height, data: kept.data.slice() };
    worker.postMessage({ type: "frame", id, frame, options }, transferablesOf(frame));
    this.#workerHasFrame = true;
  }

  #ensureWorker(): WorkerLike {
    if (this.#worker) return this.#worker;
    const worker = this.#factory();
    worker.onmessage = (e) => this.#onMessage(e.data);
    worker.onerror = () => this.#onCrash();
    this.#worker = worker;
    return worker;
  }

  #onMessage(data: unknown): void {
    if (!isFromWorker(data) || data.id !== this.#pending?.id) return;
    const pending = this.#settle();
    switch (data.type) {
      case "cells":
        pending?.resolve(data.cells);
        return;
      case "error":
        pending?.reject(new RenderError(data.message, data.name));
        return;
      default:
        data satisfies never;
    }
  }

  #onCrash(): void {
    this.#teardown();
    const pending = this.#pending;
    if (pending === null) return;
    if (pending.retried) {
      this.#settle();
      pending.reject(new WorkerCrashError("Worker crashed twice"));
      return;
    }
    pending.retried = true;
    this.#send(pending);
  }

  #teardown(): void {
    if (this.#worker === null) return;
    this.#worker.onmessage = null;
    this.#worker.onerror = null;
    this.#worker.terminate();
    this.#worker = null;
    this.#workerHasFrame = false;
  }

  #settle(): Pending | null {
    const pending = this.#pending;
    this.#pending = null;
    return pending;
  }
}
