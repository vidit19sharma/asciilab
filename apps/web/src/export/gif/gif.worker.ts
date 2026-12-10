import { type FromGifWorker, isGifJob, runGifJob } from "./run.ts";

/** The slice of DedicatedWorkerGlobalScope we use (same pattern as worker/engine.worker.ts). */
interface WorkerScope {
  onmessage: ((e: MessageEvent<unknown>) => void) | null;
  postMessage(msg: FromGifWorker): void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (e) => {
  if (!isGifJob(e.data)) {
    scope.postMessage({ type: "error", message: "invalid GIF job" });
    return;
  }
  try {
    const blob = runGifJob(e.data, (done, total) =>
      scope.postMessage({ type: "progress", done, total }),
    );
    scope.postMessage({ type: "done", blob });
  } catch (err) {
    scope.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
