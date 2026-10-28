import { expect, test } from "vitest";
import { matchRoute, type Route } from "../src/app/router.ts";

const cases: ReadonlyArray<readonly [string, Route]> = [
  ["/", { kind: "image" }],
  ["/text", { kind: "text" }],
  ["/text/", { kind: "text" }],
  ["/privacy", { kind: "privacy" }],
  ["/about/", { kind: "about" }],
  ["/TEXT", { kind: "notFound", path: "/TEXT" }],
  ["/x", { kind: "notFound", path: "/x" }],
  ["/text/extra", { kind: "notFound", path: "/text/extra" }],
];

test.each(cases)("matchRoute(%s)", (path, expected) => {
  expect(matchRoute(path)).toEqual(expected);
});
