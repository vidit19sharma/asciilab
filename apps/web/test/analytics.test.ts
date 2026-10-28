import { beforeEach, expect, test } from "vitest";
import { installAnalytics } from "../src/app/analytics.ts";

const beacon = (): HTMLScriptElement | null =>
  document.head.querySelector('script[src*="cloudflareinsights"]');

beforeEach(() => beacon()?.remove());

test("installs the beacon in prod with a token", () => {
  expect(installAnalytics({ PROD: true, VITE_CF_BEACON_TOKEN: "tok" }, document)).toBe(true);
  expect(beacon()?.getAttribute("data-cf-beacon")).toBe('{"token":"tok"}');
  expect(beacon()?.defer).toBe(true);
});

test("skips outside prod", () => {
  expect(installAnalytics({ PROD: false, VITE_CF_BEACON_TOKEN: "tok" }, document)).toBe(false);
  expect(beacon()).toBeNull();
});

test("skips without a token", () => {
  expect(installAnalytics({ PROD: true }, document)).toBe(false);
  expect(beacon()).toBeNull();
});

test("skips when VITE_ANALYTICS=0", () => {
  const env = { PROD: true, VITE_CF_BEACON_TOKEN: "tok", VITE_ANALYTICS: "0" };
  expect(installAnalytics(env, document)).toBe(false);
  expect(beacon()).toBeNull();
});
