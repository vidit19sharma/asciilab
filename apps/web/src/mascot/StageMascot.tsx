import type { JSX } from "react";
import type { Mood } from "./frames.ts";
import { Mascot } from "./Mascot.tsx";
import { SLEEP_TEXT_MS, useDozed, useMascotMood } from "./useMascotMood.ts";

/** §5: the 40-col Glyph centred on an empty or loading stage; /text dozes off after 30 s. */
export function StageMascot(props: { banner: boolean }): JSX.Element {
  const live = useMascotMood();
  const dozed = useDozed(SLEEP_TEXT_MS);
  const resting: Mood = props.banner && dozed ? "sleeping" : "waiting";
  return (
    <Mascot
      mood={live === "idle" ? resting : live}
      size={40}
      className="pointer-events-none absolute inset-0 m-auto h-max w-max text-[7px]"
    />
  );
}
