import type { JSX } from "react";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function Privacy(): JSX.Element {
  const s = strings.privacy;
  usePageMeta(s.title);
  return (
    <article className="max-w-prose mx-auto px-4 py-10 space-y-4 leading-relaxed">
      <h1 className="font-mono text-2xl font-semibold mb-6">{s.h1}</h1>
      <p>{s.local}</p>
      <p>{s.nothing}</p>
      <p>{s.urlCaveat}</p>
      <p>{s.analytics}</p>
      <p>
        {s.cspBefore}
        <code className="font-mono text-accent">{s.cspDirective}</code>
        {s.cspAfter}
        <a
          className="text-accent underline underline-offset-2"
          href="https://github.com/vidit19sharma/asciilab"
          rel="noreferrer"
        >
          {s.cspLink}
        </a>
        {s.cspEnd}
      </p>
    </article>
  );
}
