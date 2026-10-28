import type { JSX } from "react";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function About(): JSX.Element {
  const s = strings.about;
  usePageMeta(s.title);
  return (
    <article className="mx-auto max-w-[68ch] px-6 py-16 text-body text-pretty">
      <h1 className="text-h1">{s.h1}</h1>
      <p className="mt-4 text-body-lg text-text-2">{s.what}</p>
      <h2 className="mt-12 text-h3">{s.modesHeading}</h2>
      <p className="mt-3">{s.modes}</p>
      <h2 className="mt-10 text-h3">{s.creditsHeading}</h2>
      <ul className="mt-3 flex flex-col gap-2 pl-5 marker:text-text-3 list-disc">
        {s.credits.map((c) => (
          <li key={c} className="pl-1">
            {c}
          </li>
        ))}
      </ul>
    </article>
  );
}
