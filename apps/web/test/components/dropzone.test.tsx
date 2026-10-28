import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Dropzone } from "../../src/components/Dropzone.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let loaded: string[];

beforeEach(() => {
  loaded = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <Dropzone onFile={(f) => loaded.push(f.name)} className="">
        <p id="inside">art</p>
      </Dropzone>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** jsdom has no DataTransfer: a drop event carrying a minimal one with `files`. */
function drop(target: EventTarget, name: string): Event {
  const file = new File(["x"], name, { type: "image/png" });
  const e = Object.assign(new Event("drop", { bubbles: true, cancelable: true }), {
    dataTransfer: { files: [file], types: ["Files"] },
  });
  act(() => {
    target.dispatchEvent(e);
  });
  return e;
}

test("a file dropped inside the zone loads exactly once", () => {
  const inside = document.getElementById("inside");
  if (inside === null) throw new Error("missing #inside");
  drop(inside, "in.png");
  expect(loaded).toEqual(["in.png"]);
});

test("a file dropped outside the zone loads and does not navigate", () => {
  const outside = document.createElement("div");
  document.body.append(outside);
  const e = drop(outside, "out.png");
  expect(loaded).toEqual(["out.png"]);
  expect(e.defaultPrevented).toBe(true);
  outside.remove();
});
