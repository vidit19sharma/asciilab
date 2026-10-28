import { CaretRight, Check, Copy } from "@phosphor-icons/react";
import { type JSX, useEffect, useState } from "react";
import { Link } from "../app/Link.tsx";
import { IconButton } from "../components/ui/Button.tsx";
import { Chip } from "../components/ui/Chip.tsx";
import { faq, landing } from "./landingCopy.ts";
import { exportFormats, getSamples, getShowcase } from "./samples.ts";

const container = "mx-auto max-w-[1200px] px-4 md:px-6";
const section = "pt-16 md:pt-24";
const h2 = "text-h2 text-balance";
const art = "font-mono leading-[1.2] whitespace-pre text-text";

// `<` escaped so the JSON can never close the script element. type=application/ld+json is a
// data block, never executed, so `script-src 'self'` does not apply.
const faqJsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
}).replace(/</g, "\\u003c");

const [dither, exportsFeature, bannerFeature] = landing.features;

function Showcase(): JSX.Element {
  const tiles = getShowcase();
  return (
    <section aria-labelledby="showcase" className={section}>
      <div className={container}>
        <h2 id="showcase" className={h2}>
          {landing.showcaseHeading}
        </h2>
        <p className="mt-3 max-w-[56ch] text-body text-text-2">{landing.showcaseBody}</p>
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable rail must be keyboard-scrollable */}
      <ul tabIndex={0} aria-label={landing.showcaseRail} className="rail mt-10">
        {tiles.map((t) => {
          const copy = landing.showcase[t.mode];
          return (
            <li key={t.mode} className="shrink-0 snap-start">
              <figure>
                <div
                  role="img"
                  aria-label={landing.showcaseLabel(copy.title)}
                  className="flex h-[220px] w-[300px] items-center justify-center overflow-hidden rounded-14 bg-stage ring-1 ring-line md:h-[260px] md:w-[360px]"
                >
                  {t.html ? (
                    <pre
                      aria-hidden="true"
                      className={`${art} text-[7.5px] md:text-[9px]`}
                      // biome-ignore lint/security/noDangerouslySetInnerHtml: engine output, every glyph HTML-escaped
                      dangerouslySetInnerHTML={{ __html: t.art }}
                    />
                  ) : (
                    <pre aria-hidden="true" className={`${art} text-[7.5px] md:text-[9px]`}>
                      {t.art}
                    </pre>
                  )}
                </div>
                <figcaption className="mt-3 flex flex-col gap-0.5">
                  <span className="text-label text-text">{copy.title}</span>
                  <span className="text-caption text-text-2">{copy.body}</span>
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function useSlantBanner(): string {
  const [text, setText] = useState("");
  useEffect(() => {
    let live = true;
    // The FIGlet fonts are a large chunk: fetch them after the landing mounts, off the `/` path.
    void Promise.all([import("../lib/figlet.ts"), import("@asciilab/engine")]).then(
      ([figlet, engine]) => {
        const cells = figlet.renderBanner({
          text: "asciilab",
          font: "slant",
          layout: "smushed",
          width: 80,
          align: "left",
        });
        if (live) setText(engine.toText(cells));
      },
    );
    return () => {
      live = false;
    };
  }, []);
  return text;
}

function Capabilities(): JSX.Element {
  const samples = getSamples();
  const slant = useSlantBanner();
  const cell = "rounded-20 border border-line bg-surface p-6 md:p-8";
  return (
    <section aria-labelledby="features" className={`${container} ${section}`}>
      <h2 id="features" className={h2}>
        {landing.featuresHeading}
      </h2>
      <div className="mt-10 grid gap-6 md:grid-cols-12">
        <article
          className={`${cell} grid min-w-0 items-center gap-6 md:col-span-7 lg:grid-cols-[minmax(0,1fr)_auto]`}
        >
          <div>
            <h3 className="text-h3">{dither.title}</h3>
            <p className="mt-2 max-w-[52ch] text-body text-text-2">{dither.body}</p>
          </div>
          <pre
            role="img"
            aria-label={dither.sampleLabel}
            className={`${art} w-fit max-w-full overflow-x-auto rounded-14 bg-stage p-4 text-[10px] ring-1 ring-line`}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: engine output, every glyph HTML-escaped
            dangerouslySetInnerHTML={{ __html: samples.ditherHtml }}
          />
        </article>
        <article className={`${cell} flex min-w-0 flex-col justify-center md:col-span-5`}>
          <h3 className="text-h3">{exportsFeature.title}</h3>
          <p className="mt-2 text-body text-text-2">{exportsFeature.body}</p>
          <ul aria-label={exportsFeature.sampleLabel} className="mt-6 flex flex-wrap gap-2">
            {exportFormats.map((x) => (
              <li key={x}>
                <Chip className="font-mono">{x}</Chip>
              </li>
            ))}
          </ul>
        </article>
        <article
          className={`${cell} grid min-w-0 items-center gap-6 md:col-span-12 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]`}
        >
          <div>
            <h3 className="text-h3">{bannerFeature.title}</h3>
            <p className="mt-2 max-w-[44ch] text-body text-text-2">{bannerFeature.body}</p>
            <Link
              href="/text"
              className="mt-6 inline-flex h-11 items-center rounded-10 border border-line-strong bg-surface-2 px-4 text-label text-text shadow-hairline transition-[scale,border-color] duration-120 ease-out hover:border-control active:scale-[.97]"
            >
              {landing.bannerLink}
            </Link>
          </div>
          <pre
            role="img"
            aria-label={bannerFeature.sampleLabel}
            className={`${art} min-h-[8em] overflow-x-auto rounded-14 bg-stage p-5 text-[12px] ring-1 ring-line md:text-[15px]`}
          >
            {slant}
          </pre>
        </article>
      </div>
    </section>
  );
}

function How(): JSX.Element {
  return (
    <section aria-labelledby="how" className={`${container} ${section}`}>
      <h2 id="how" className={h2}>
        {landing.howHeading}
      </h2>
      <ol className="mt-10 grid gap-8 md:grid-cols-3">
        {landing.howSteps.map((s, i) => (
          <li key={s.title} className="border-t border-line pt-5">
            <span className="text-readout text-text-3">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="mt-2 text-h3">{s.title}</h3>
            <p className="mt-2 text-body text-text-2">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 max-w-[65ch]">
        <p className="text-body">{landing.privacyPromise}</p>
        <p className="mt-3 text-body text-text-2">{landing.privacyCaveat}</p>
        <Link href="/privacy" className="prose-link mt-4 inline-block text-label">
          {landing.privacyLink}
        </Link>
      </div>
    </section>
  );
}

function Faq(): JSX.Element {
  return (
    <section aria-labelledby="faq" className={`${container} ${section}`}>
      <h2 id="faq" className={h2}>
        {landing.faqHeading}
      </h2>
      <div className="mt-10 grid items-start gap-3 md:grid-cols-2">
        {faq.map((f) => (
          <details key={f.q} className="group rounded-10 border border-line bg-surface">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 text-label text-text select-none transition-[scale] duration-120 ease-out active:scale-[.99] [&::-webkit-details-marker]:hidden">
              <CaretRight
                size={16}
                weight="bold"
                aria-hidden="true"
                className="shrink-0 text-text-3 transition-transform duration-180 ease-out group-open:rotate-90"
              />
              {f.q}
            </summary>
            <p className="pr-4 pb-4 pl-11 text-body text-text-2">{f.a}</p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON data block, `<` escaped
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />
    </section>
  );
}

function CopyCommand(props: { cmd: string }): JSX.Element {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <IconButton
      label={copied ? landing.copied : landing.copyCommand}
      size="sm"
      icon={
        copied ? (
          <Check size={16} weight="bold" aria-hidden="true" />
        ) : (
          <Copy size={16} weight="bold" aria-hidden="true" />
        )
      }
      onClick={() => {
        navigator.clipboard.writeText(props.cmd).then(
          () => setCopied(true),
          () => setCopied(false),
        );
      }}
    />
  );
}

function Developers(): JSX.Element {
  return (
    <section aria-labelledby="developers" className={`${container} py-16 md:py-24`}>
      <div className="grid gap-6 rounded-14 border border-line bg-surface p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:p-8">
        <div>
          <h2 id="developers" className="text-h3">
            {landing.devHeading}
          </h2>
          <p className="mt-1 text-body text-text-2">{landing.devBody}</p>
        </div>
        <ul className="flex min-w-0 flex-col gap-3">
          {landing.commands.map((c) => (
            <li key={c.cmd} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex h-11 min-w-0 max-w-full items-center justify-between gap-1 rounded-10 sm:w-[19rem] border border-line-strong bg-surface-2 pr-1 pl-3">
                <code className="truncate font-mono text-[13px] text-text">{c.cmd}</code>
                <CopyCommand cmd={c.cmd} />
              </span>
              <a
                href={`https://www.npmjs.com/package/${c.pkg}`}
                rel="noreferrer"
                className="prose-link text-caption"
              >
                {landing.npmLink(c.pkg)}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Landing(): JSX.Element {
  return (
    <div className="border-t border-line">
      <Showcase />
      <Capabilities />
      <How />
      <Faq />
      <Developers />
    </div>
  );
}
