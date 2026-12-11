import type { JSX } from "react";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function Privacy(): JSX.Element {
  const s = strings.privacy;
  usePageMeta(s.title);
  return (
    <article className="mx-auto max-w-[68ch] px-6 py-16 text-body text-pretty">
      <h1 className="text-h1">{s.h1}</h1>
      <p className="mt-4 text-body-lg text-text-2">{s.lede}</p>
      <h2 className="mt-12 text-h3">{s.sections.device}</h2>
      <p className="mt-3">{s.local}</p>
      <p className="mt-3">{s.nothing}</p>
      <p className="mt-3">{strings.camera.privacy}</p>
      <h2 className="mt-10 text-h3">{s.sections.url}</h2>
      <p className="mt-3">{s.urlCaveat}</p>
      <h2 className="mt-10 text-h3">{s.sections.analytics}</h2>
      <p className="mt-3">{s.analytics}</p>
      <h2 className="mt-10 text-h3">{s.sections.csp}</h2>
      <p className="mt-3">
        {s.cspBefore}
        <code className="rounded-6 border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.875em] text-text">
          {s.cspDirective}
        </code>
        {s.cspAfter}
        <a className="prose-link" href="https://github.com/vidit19sharma/asciilab" rel="noreferrer">
          {s.cspLink}
        </a>
        {s.cspEnd}
      </p>
    </article>
  );
}
