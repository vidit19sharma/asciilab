import type { JSX, ReactNode } from "react";
import { GLYPH_MARK } from "../mascot/frames.ts";
import { strings } from "../strings.ts";
import { Link } from "./Link.tsx";

const linkClass =
  "inline-flex items-center py-0.5 pointer-coarse:min-h-11 text-text-2 transition-[color,scale] duration-120 ease-out hover:text-text active:scale-[.97]";
const REPO = "https://github.com/vidit19sharma/asciilab";
const NPM_PACKAGES = ["asciilab", "@asciilab/engine"] as const;

function Group(props: { title: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-label text-text">{props.title}</h2>
      <ul className="flex flex-col gap-1.5">{props.children}</ul>
    </div>
  );
}

export function Footer(): JSX.Element {
  const f = strings.footer;
  return (
    <footer className="border-t border-line text-caption">
      <nav
        aria-label={f.navLabel}
        className="mx-auto grid max-w-[1440px] gap-10 px-4 py-12 sm:grid-cols-[1fr_auto_auto] sm:gap-16 md:px-6"
      >
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="self-start pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center text-[17px] font-semibold tracking-[-0.02em] text-text"
          >
            {strings.wordmark}
            <span className="text-accent">{strings.wordmarkDot}</span>
          </Link>
          <p className="max-w-[40ch] text-text-2">{f.promise}</p>
          <pre aria-hidden="true" className="mascot-mark mt-4 text-[11px]">
            {GLYPH_MARK}
          </pre>
        </div>
        <Group title={f.product}>
          <li>
            <Link className={linkClass} href="/convert">
              {f.image}
            </Link>
          </li>
          <li>
            <Link className={linkClass} href="/text">
              {f.text}
            </Link>
          </li>
          <li>
            <Link className={linkClass} href="/privacy">
              {f.privacy}
            </Link>
          </li>
          <li>
            <Link className={linkClass} href="/about">
              {f.about}
            </Link>
          </li>
        </Group>
        <Group title={f.code}>
          <li>
            <a className={linkClass} href={REPO} rel="noreferrer">
              {f.github}
            </a>
          </li>
          {NPM_PACKAGES.map((pkg) => (
            <li key={pkg}>
              <a
                className={linkClass}
                href={`https://www.npmjs.com/package/${pkg}`}
                rel="noreferrer"
              >
                {`${f.npm} ${pkg}`}
              </a>
            </li>
          ))}
          <li>
            <a className={linkClass} href={`${REPO}/blob/main/LICENSE`} rel="noreferrer">
              {f.license}
            </a>
          </li>
        </Group>
      </nav>
    </footer>
  );
}
