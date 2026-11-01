import { beforeEach, expect, test, vi } from "vitest";
import { DEMO_KEY, pickDemo, sessionStore } from "../../src/app/demoPick.ts";

const never = (): number => {
  throw new Error("random must not be called");
};

beforeEach(() => sessionStorage.clear());

test("?demo=N wins over the stored pick and is not persisted", () => {
  sessionStorage.setItem(DEMO_KEY, "2");
  expect(pickDemo("?demo=3", sessionStorage, never)).toBe(3);
  expect(sessionStorage.getItem(DEMO_KEY)).toBe("2");
});

test("?demo=N works without storage", () => {
  expect(pickDemo("?m=braille&demo=4", null, never)).toBe(4);
});

test.each(["0", "5", "1.5", "", "x", "01", " 2"])(
  "an invalid ?demo=%j falls through to the stored pick",
  (raw) => {
    sessionStorage.setItem(DEMO_KEY, "2");
    expect(pickDemo(`?demo=${encodeURIComponent(raw)}`, sessionStorage, never)).toBe(2);
  },
);

test("a stored pick is reused for the session", () => {
  sessionStorage.setItem(DEMO_KEY, "4");
  expect(pickDemo("", sessionStorage, never)).toBe(4);
});

test("an invalid stored pick is replaced by a fresh random one", () => {
  sessionStorage.setItem(DEMO_KEY, "9");
  expect(pickDemo("", sessionStorage, () => 0.3)).toBe(2);
  expect(sessionStorage.getItem(DEMO_KEY)).toBe("2");
});

test("random maps [0, 1) evenly onto 1..4 and stores the pick", () => {
  const picks = [0, 0.249, 0.25, 0.5, 0.75, 0.999].map((r) => {
    sessionStorage.clear();
    return pickDemo("", sessionStorage, () => r);
  });
  expect(picks).toEqual([1, 1, 2, 3, 4, 4]);
  expect(sessionStorage.getItem(DEMO_KEY)).toBe("4");
});

test("without storage the pick is random every time", () => {
  expect(pickDemo("", null, () => 0.6)).toBe(3);
});

test("storage that throws on write still yields a pick", () => {
  const broken = {
    getItem: () => null,
    setItem: () => {
      throw new DOMException("quota", "QuotaExceededError");
    },
  };
  expect(pickDemo("", broken, () => 0.1)).toBe(1);
});

test("sessionStore returns null when storage access throws", () => {
  const denied = vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
  expect(sessionStore()).toBeNull();
  denied.mockRestore();
  expect(sessionStore()).toBe(window.sessionStorage);
});
