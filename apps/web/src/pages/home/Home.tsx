import { type JSX, useRef } from "react";
import { usePageMeta } from "../../app/pageMeta.ts";
import { useMediaQuery } from "../../app/useMediaQuery.ts";
import { REDUCED_MOTION } from "../../mascot/Mascot.tsx";
import { strings } from "../../strings.ts";
import { HomeHero } from "./HomeHero.tsx";
import { HomeModes } from "./HomeModes.tsx";
import { HomeSections } from "./HomeSections.tsx";
import { useHomeRenders } from "./useHomeRenders.ts";

/** `/`: hero that develops into ASCII, five-modes strip, privacy, export, developers, CTA (spec §4). */
export function Home(): JSX.Element {
  usePageMeta(strings.home.title);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const img = useRef<HTMLImageElement>(null);
  const renders = useHomeRenders(img);
  return (
    <>
      <HomeHero renders={renders} imgRef={img} reduced={reduced} />
      <HomeModes renders={renders} reduced={reduced} />
      <HomeSections />
    </>
  );
}
