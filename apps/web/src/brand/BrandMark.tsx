import type { JSX } from "react";
import { strings } from "../strings.ts";

/**
 * The brand mark `[a.]` as live JetBrains Mono text (home spec §14): one span per glyph so the
 * home hero can type it in (`animated`; every other placement is static); spacing and size live
 * in `.brand-mark` (index.css). Decorative: the wordmark beside it or the page's h1 carries the name.
 */
export function BrandMark(props: { className?: string; animated?: boolean }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      data-animated={props.animated === true ? "" : undefined}
      className={props.className === undefined ? "brand-mark" : `brand-mark ${props.className}`}
    >
      <span>[</span>
      <span>a</span>
      <span className="text-accent">.</span>
      <span>]</span>
    </span>
  );
}

/**
 * `[a.] asciilab` (§14.2): a 15px mark (stems as heavy as the 17px wordmark's) dropped 0.057em so
 * its bracket centre sits on the wordmark's x-height centre. One inline run: never parts or wraps.
 */
export function BrandLockup(): JSX.Element {
  return (
    <span className="whitespace-nowrap text-[17px] font-semibold tracking-[-0.02em] text-text">
      <BrandMark className="mr-1 align-[-0.057em] text-[15px]" />
      {strings.wordmark}
    </span>
  );
}
