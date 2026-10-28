import type { JSX } from "react";
import { Link } from "../app/Link.tsx";
import { faq, landing } from "./landingCopy.ts";
import { exportFormats, getSamples } from "./samples.ts";

const h2 = "font-mono text-xl font-semibold mb-4";
const sampleClass =
  "font-mono text-xs leading-[1.15] text-text bg-surface border border-line rounded p-3 overflow-x-auto";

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

export function Landing(): JSX.Element {
  const samples = getSamples();
  return (
    <div className="max-w-screen-lg mx-auto px-4 py-12 space-y-16 leading-relaxed">
      <section aria-labelledby="features">
        <h2 id="features" className={h2}>
          {landing.featuresHeading}
        </h2>
        <div className="space-y-10">
          {landing.features.map((f) => (
            <div key={f.key} className="grid gap-4 md:grid-cols-2 items-center">
              <div>
                <h3 className="font-mono font-semibold mb-2">{f.title}</h3>
                <p className="text-muted">{f.body}</p>
              </div>
              <figure className="w-fit max-w-full mx-auto">
                {f.key === "dither" ? (
                  <pre
                    role="img"
                    aria-label={f.sampleLabel}
                    className={sampleClass}
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: engine output, every glyph HTML-escaped
                    dangerouslySetInnerHTML={{ __html: samples.ditherHtml }}
                  />
                ) : (
                  <pre role="img" aria-label={f.sampleLabel} className={sampleClass}>
                    {samples[f.key]}
                  </pre>
                )}
                {f.key === "blocks" && (
                  <figcaption>
                    <ul className="flex flex-wrap justify-center gap-2 mt-2 font-mono text-xs text-muted">
                      {exportFormats.map((x) => (
                        <li key={x} className="border border-line rounded px-1.5">
                          {x}
                        </li>
                      ))}
                    </ul>
                  </figcaption>
                )}
              </figure>
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="how">
        <h2 id="how" className={h2}>
          {landing.howHeading}
        </h2>
        <ol className="list-decimal pl-5 space-y-1 mb-4">
          {landing.howSteps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="mb-2">{landing.privacyPromise}</p>
        <p className="text-muted mb-2">{landing.privacyCaveat}</p>
        <Link href="/privacy" className="text-accent underline underline-offset-2">
          {landing.privacyLink}
        </Link>
      </section>
      <section aria-labelledby="faq">
        <h2 id="faq" className={h2}>
          {landing.faqHeading}
        </h2>
        <div className="space-y-2">
          {faq.map((f) => (
            <details key={f.q} className="border border-line rounded px-4 py-2">
              <summary className="cursor-pointer font-semibold py-1">{f.q}</summary>
              <p className="text-muted pt-1">{f.a}</p>
            </details>
          ))}
        </div>
        <script
          type="application/ld+json"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static JSON data block, `<` escaped
          dangerouslySetInnerHTML={{ __html: faqJsonLd }}
        />
      </section>
    </div>
  );
}
