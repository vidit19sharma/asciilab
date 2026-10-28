import type { JSX } from "react";
import { Link } from "../app/Link.tsx";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function NotFound(): JSX.Element {
  const s = strings.notFound;
  usePageMeta(s.title, false);
  return (
    <article className="mx-auto max-w-[68ch] px-6 py-16 text-body text-pretty">
      <p aria-hidden="true" className="font-mono text-readout text-text-3">
        404
      </p>
      <h1 className="mt-2 text-h1">{s.h1}</h1>
      <p className="mt-6">
        <Link href="/" className="prose-link text-label">
          {s.home}
        </Link>
      </p>
    </article>
  );
}
