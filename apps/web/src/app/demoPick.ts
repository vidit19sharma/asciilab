/** One of the four mascot poses in public/demo/{1..4}.png. */
export type DemoPick = 1 | 2 | 3 | 4;

/** sessionStorage key: one pose per tab session, so a reload does not reshuffle the hero. */
export const DEMO_KEY = "asciilab.demo";

const parse = (raw: string | null): DemoPick | null => {
  switch (raw) {
    case "1":
      return 1;
    case "2":
      return 2;
    case "3":
      return 3;
    case "4":
      return 4;
    default:
      return null;
  }
};

/**
 * `?demo=N` (1–4) wins and is not persisted; else the session's stored pick; else a random
 * pose, stored. `?demo` is not a setting: urlState neither reads nor writes it.
 */
export function pickDemo(
  search: string,
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  random: () => number,
): DemoPick {
  const forced = parse(new URLSearchParams(search).get("demo"));
  if (forced !== null) return forced;
  const stored = parse(storage?.getItem(DEMO_KEY) ?? null);
  if (stored !== null) return stored;
  const pick = parse(String(Math.floor(random() * 4) + 1)) ?? 1;
  try {
    storage?.setItem(DEMO_KEY, String(pick));
  } catch {
    // storage full or disabled: the pick lives for this page only
  }
  return pick;
}

/** `sessionStorage`, or null where access throws (disabled storage): a fresh pose per load. */
export function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
