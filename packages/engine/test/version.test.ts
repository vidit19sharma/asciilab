import { expect, test } from "vitest";
import { VERSION } from "../src/index.ts";

test("VERSION matches package version", () => {
  expect(VERSION).toBe("0.0.0");
});
