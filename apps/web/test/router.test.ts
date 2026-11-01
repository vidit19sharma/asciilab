import { expect, test, vi } from "vitest";
import { matchRoute, type Route, redirectLegacyQuery } from "../src/app/router.ts";

const cases: ReadonlyArray<readonly [string, Route]> = [
  ["/", { kind: "home" }],
  ["/convert", { kind: "image" }],
  ["/convert/", { kind: "image" }],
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

function redirect(url: string): { moved: boolean; calls: unknown[][] } {
  const u = new URL(url, "https://asciilab.test");
  const replaceState = vi.fn();
  const moved = redirectLegacyQuery(
    { pathname: u.pathname, search: u.search, hash: u.hash },
    { replaceState },
  );
  return { moved, calls: replaceState.mock.calls };
}

test.each([
  ["/?m=braille", "/convert?m=braille"],
  ["/?m=braille&c=80#x", "/convert?m=braille&c=80#x"],
  ["/?m=braille&demo=2", "/convert?m=braille&demo=2"],
  ["/?unknown=1", "/convert?unknown=1"],
])("redirectLegacyQuery(%s) → %s, query and hash byte for byte", (from, to) => {
  expect(redirect(from)).toEqual({ moved: true, calls: [[null, "", to]] });
});

test.each(["/", "/?", "/?demo=2", "/text?x=1", "/convert?m=braille"])(
  "redirectLegacyQuery(%s) leaves the URL alone",
  (from) => {
    expect(redirect(from)).toEqual({ moved: false, calls: [] });
  },
);
