import type { JSX } from "react";
import { Link } from "../../app/Link.tsx";
import { buttonClass } from "../../components/ui/Button.tsx";
import { Chip } from "../../components/ui/Chip.tsx";
import { strings } from "../../strings.ts";
import { landing } from "../landingCopy.ts";

/** DESIGN.md rhythm: 64 px mobile / 96 px desktop between sections, the 1200 px landing container. */
const CONTAINER = "mx-auto max-w-[1200px] px-4 md:px-6";
const SECTION = `${CONTAINER} pt-16 md:pt-24`;
const BODY = "mt-4 max-w-[60ch] text-body-lg text-pretty text-text-2";
/** Wraps instead of scrolling: a scroll region would need a tab stop (D17). */
const CODE =
  "mt-2 whitespace-pre-wrap rounded-14 p-4 text-readout text-text ring-1 ring-line [overflow-wrap:anywhere]";

/** Private by design, export anywhere, CLI and library, final CTA: static markup (§4.3–4.6). */
export function HomeSections(): JSX.Element {
  const h = strings.home;
  return (
    <>
      <section aria-labelledby="home-privacy" className={SECTION}>
        <h2 id="home-privacy" className="text-h2 text-balance">
          {h.privacyTitle}
        </h2>
        <p className={BODY}>{landing.privacyPromise}</p>
        <p className="mt-4">
          <Link
            href="/privacy"
            className="prose-link inline-flex items-center text-label pointer-coarse:min-h-11"
          >
            {landing.privacyLink}
          </Link>
        </p>
      </section>
      <section aria-labelledby="home-export" className={SECTION}>
        <h2 id="home-export" className="text-h2 text-balance">
          {h.exportTitle}
        </h2>
        <p className={BODY}>{h.exportBody}</p>
        <ul aria-label={h.exportFormatsLabel} className="mt-6 flex flex-wrap gap-2">
          {h.exportFormats.map((f) => (
            <li key={f}>
              <Chip className={f.startsWith(".") ? "font-mono" : ""}>{f}</Chip>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="home-dev" className={SECTION}>
        <h2 id="home-dev" className="text-h2 text-balance">
          {h.devTitle}
        </h2>
        <p className={BODY}>{landing.devBody}</p>
        <div className="mt-8 grid gap-6 md:grid-cols-[2fr_3fr]">
          <div className="min-w-0">
            <p className="text-label text-text-2">{h.cliLabel}</p>
            <pre className={CODE}>
              <code>{landing.commands[0].cmd}</code>
            </pre>
          </div>
          <div className="min-w-0">
            <p className="text-label text-text-2">{h.libraryLabel}</p>
            <pre className={CODE}>
              <code>{h.librarySnippet}</code>
            </pre>
          </div>
        </div>
      </section>
      {/* The page's closing beat: the rhythm step on top, a longer rest before the footer. */}
      <section
        aria-labelledby="home-cta"
        className={`${CONTAINER} pt-16 pb-24 text-center md:pt-24 md:pb-32`}
      >
        <h2 id="home-cta" className="text-h2 text-balance">
          {h.ctaTitle}
        </h2>
        <div className="mt-8">
          <Link href="/convert" className={buttonClass("primary", "md")}>
            {h.cta}
          </Link>
        </div>
      </section>
    </>
  );
}
