// apps/web/src/mascot/useMascotMood.ts
import { useEffect, useState } from "react";
import { activeStatus, type Status, useAppStore } from "../state/store.ts";
import type { Mood } from "./frames.ts";

/** §4: the 404 dozes off after 10 s idle, the empty /text placeholder after 30 s. */
export const SLEEP_404_MS = 10_000;
export const SLEEP_TEXT_MS = 30_000;

/** Store status → mood. Placement moods (waiting, done, sleeping) are chosen by their owners. */
export function moodFor(status: Status): Mood {
  switch (status) {
    case "loading":
    case "rendering":
      return "working";
    case "error":
      return "error";
    case "idle":
    case "ready":
      return "idle";
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

/** How long a copy success shows `done` before the status mood returns. */
export const DONE_MS = 900;

/** Status mood, or `done` for DONE_MS after each `celebrations` bump since mount. */
export function useMascotMood(): Mood {
  const status = useAppStore((s) => moodFor(activeStatus(s)));
  const celebrations = useAppStore((s) => s.celebrations);
  const [seen, setSeen] = useState(celebrations);
  useEffect(() => {
    if (celebrations === seen) return;
    const id = setTimeout(() => setSeen(celebrations), DONE_MS);
    return () => clearTimeout(id);
  }, [celebrations, seen]);
  return celebrations === seen ? status : "done";
}

/** True once `ms` have passed since mount; owners remount (or unmount) to reset it. */
export function useDozed(ms: number): boolean {
  const [dozed, setDozed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setDozed(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return dozed;
}
