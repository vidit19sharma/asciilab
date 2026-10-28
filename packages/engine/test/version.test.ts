import { expect, test } from "vitest";
import { VERSION } from "../src/index.ts";

test("VERSION is the release version", () => {
  expect(VERSION).toBe("1.0.0");
});
