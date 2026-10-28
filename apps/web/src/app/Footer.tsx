import type { JSX } from "react";
import { strings } from "../strings.ts";
import { Link } from "./Link.tsx";

const linkClass = "hover:text-text";

export function Footer(): JSX.Element {
  const f = strings.footer;
  return (
    <footer className="border-t border-line text-muted text-sm">
      <nav
        aria-label={f.navLabel}
        className="max-w-screen-2xl mx-auto px-4 py-4 flex flex-wrap gap-x-6 gap-y-2"
      >
        <a className={linkClass} href="https://github.com/vidit19sharma/asciilab" rel="noreferrer">
          {f.github}
        </a>
        <a className={linkClass} href="https://www.npmjs.com/package/asciilab" rel="noreferrer">
          {f.npm}
        </a>
        <Link className={linkClass} href="/privacy">
          {f.privacy}
        </Link>
        <Link className={linkClass} href="/about">
          {f.about}
        </Link>
        <span className="ml-auto">{f.license}</span>
      </nav>
    </footer>
  );
}
