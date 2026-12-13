import { expect, test } from "vitest";
import { revealAnimate, takeReveal } from "../../src/animate/reveal.ts";
import { appStore } from "../../src/state/store.ts";

test("every reveal bumps the request counter by one", () => {
  const before = appStore.getState().animateRequest;
  revealAnimate();
  revealAnimate();
  expect(appStore.getState().animateRequest).toBe(before + 2);
});

test("a reveal is answered once: a later mount with the same counter does not scroll again", () => {
  revealAnimate();
  expect([takeReveal(), takeReveal()]).toEqual([true, false]);
});
