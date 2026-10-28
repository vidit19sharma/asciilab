import type { JSX } from "react";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function About(): JSX.Element {
  const s = strings.about;
  usePageMeta(s.title);
  return (
    <article className="max-w-prose mx-auto px-4 py-10 space-y-4 leading-relaxed">
      <h1 className="font-mono text-2xl font-semibold mb-6">{s.h1}</h1>
      <p>{s.what}</p>
      <p>{s.modes}</p>
      <h2 className="font-mono text-lg font-semibold pt-4">{s.creditsHeading}</h2>
      <ul className="list-disc pl-5 space-y-1">
        {s.credits.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </article>
  );
}
