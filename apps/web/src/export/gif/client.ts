import type { WorkerLike } from "../../worker/client.ts";
import { type GifJob, isFromGifWorker } from "./run.ts";

/** Seam replaced in tests. One worker per export; `terminate()` is the cancel. */
export const gifDeps: { worker(): WorkerLike } = {
  worker: () => new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" }),
};

export interface GifProgress {
  readonly done: number;
  readonly total: number;
}

export function exportGif(
  job: GifJob,
  opts: { readonly signal: AbortSignal; onProgress(p: GifProgress): void },
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (opts.signal.aborted) {
      reject(opts.signal.reason);
      return;
    }
    const worker = gifDeps.worker();
    const finish = (): void => {
      worker.terminate();
      opts.signal.removeEventListener("abort", onAbort);
    };
    const onAbort = (): void => {
      finish();
      reject(opts.signal.reason);
    };
    opts.signal.addEventListener("abort", onAbort, { once: true });
    worker.onerror = () => {
      finish();
      reject(new Error("GIF worker crashed"));
    };
    worker.onmessage = (e) => {
      const m: unknown = e.data;
      if (!isFromGifWorker(m)) return;
      switch (m.type) {
        case "progress":
          opts.onProgress(m);
          return;
        case "done":
          finish();
          resolve(m.blob);
          return;
        case "error":
          finish();
          reject(new Error(m.message));
          return;
        default: {
          const unreachable: never = m;
          throw new Error(`unknown message ${String(unreachable)}`);
        }
      }
    };
    worker.postMessage(job);
  });
}
