import { createHandler } from "./handler.ts";
import { type FromWorker, isToWorker, transferablesOf } from "./protocol.ts";

/** The slice of DedicatedWorkerGlobalScope we use; avoids pulling the WebWorker lib into tsconfig. */
interface WorkerScope {
  onmessage: ((e: MessageEvent<unknown>) => void) | null;
  postMessage(msg: FromWorker, transfer: ArrayBuffer[]): void;
}

const scope = self as unknown as WorkerScope;
const handler = createHandler();

scope.onmessage = (e) => {
  if (!isToWorker(e.data)) return;
  const reply = handler.handle(e.data);
  scope.postMessage(reply, reply.type === "cells" ? transferablesOf(reply.cells) : []);
};
