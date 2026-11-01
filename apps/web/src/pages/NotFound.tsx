import type { JSX } from "react";
import { Link } from "../app/Link.tsx";
import { usePageMeta } from "../app/pageMeta.ts";
import { Mascot } from "../mascot/Mascot.tsx";
import { SLEEP_404_MS, useDozed } from "../mascot/useMascotMood.ts";
import { strings } from "../strings.ts";

export function NotFound(): JSX.Element {
  const s = strings.notFound;
  usePageMeta(s.title, false);
  const dozed = useDozed(SLEEP_404_MS);
  return (
    <article className="mx-auto max-w-[68ch] px-6 py-16 text-body text-pretty">
      <Mascot mood={dozed ? "sleeping" : "idle"} size={48} className="mb-8 text-[6px]" />
      <p aria-hidden="true" className="font-mono text-readout text-text-3">
        404
      </p>
      <h1 className="mt-2 text-h1">{s.h1}</h1>
      <p className="mt-6">
        <Link href="/convert" className="prose-link text-label">
          {s.home}
        </Link>
      </p>
    </article>
  );
}
