import { type JSX, type RefObject, useRef } from "react";
import { Link } from "../../app/Link.tsx";
import { useMediaQuery, WIDE_QUERY } from "../../app/useMediaQuery.ts";
import { buttonClass } from "../../components/ui/Button.tsx";
import { Mascot } from "../../mascot/Mascot.tsx";
import { strings } from "../../strings.ts";
import { colsOf } from "./modes.ts";
import { useHeroProgress } from "./useHeroProgress.ts";
import type { HomeRenders } from "./useHomeRenders.ts";

/** DESIGN.md allows two uppercase eyebrows per landing: this hero and the modes section (D21). */
export const eyebrowClass = "text-caption font-medium uppercase tracking-[0.14em] text-text-2";

export function HomeHero(props: {
  renders: HomeRenders;
  imgRef: RefObject<HTMLImageElement | null>;
  reduced: boolean;
}): JSX.Element {
  const h = strings.home;
  const { src, aspect, hero } = props.renders;
  const wide = useMediaQuery(WIDE_QUERY);
  const track = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  useHeroProgress(track, art, props.reduced);
  return (
    <section aria-labelledby="home-h1" className="mx-auto max-w-[1200px] px-4 md:px-6">
      <div className="flex items-end justify-start gap-10 pt-10 md:pt-12">
        <div className="min-w-0">
          <p className={eyebrowClass}>{h.eyebrow}</p>
          <h1 id="home-h1" className="mt-3 text-h1 text-balance md:text-display">
            {h.h1}
          </h1>
          <p className="mt-4 max-w-[52ch] text-body-lg text-pretty text-text-2">{h.sub}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/convert" className={buttonClass("primary", "md")}>
              {h.cta}
            </Link>
            <Link href="/text" className={buttonClass("secondary", "md")}>
              {h.ctaBanner}
            </Link>
          </div>
        </div>
        {/* Mounted only at lg+: a CSS-hidden instance would still claim the one animation lock. */}
        {wide ? <Mascot mood="idle" size={64} className="-mt-10 shrink-0 text-[3.5px]" /> : null}
      </div>
      <div ref={track} className="hero-track">
        <div className="hero-sticky">
          <div className="art-frame hero-frame">
            <div
              ref={art}
              role="img"
              aria-label={h.heroDescription}
              data-art={hero === null ? undefined : ""}
              className="art-box hero-art"
              style={{ "--ar": aspect ?? 1, "--cols": hero === null ? 96 : colsOf(hero) }}
            >
              {/* The LCP element; the square frame reserves its box from first paint (§5.2). */}
              <img ref={props.imgRef} src={src} alt="" decoding="async" fetchPriority="high" />
              {hero === null ? null : <pre aria-hidden="true">{hero}</pre>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
