import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { Button, buttonClass } from "../../src/components/ui/Button.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("Button renders exactly buttonClass(variant, size), so link CTAs look identical", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() =>
    root.render(
      <Button variant="primary" size="md" className="extra">
        Go
      </Button>,
    ),
  );
  expect(host.querySelector("button")?.className).toBe(`${buttonClass("primary", "md")} extra`);
  expect(buttonClass("primary", "md")).not.toBe(buttonClass("secondary", "md"));
  act(() => root.unmount());
});
