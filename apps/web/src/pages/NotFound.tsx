import type { JSX } from "react";
import { Link } from "../app/Link.tsx";
import { usePageMeta } from "../app/pageMeta.ts";
import { strings } from "../strings.ts";

export function NotFound(): JSX.Element {
  const s = strings.notFound;
  usePageMeta(s.title, false);
  return (
    <article className="max-w-prose mx-auto px-4 py-10 space-y-4">
      <h1 className="font-mono text-2xl font-semibold">{s.h1}</h1>
      <p>
        <Link href="/" className="text-accent underline underline-offset-2">
          {s.home}
        </Link>
      </p>
    </article>
  );
}
