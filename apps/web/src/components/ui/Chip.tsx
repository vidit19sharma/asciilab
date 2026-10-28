import type { JSX, ReactNode } from "react";

/** Small static pill for metadata (formats, sizes, status). Not interactive. */
export function Chip(props: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-caption text-text-2 ${props.className ?? ""}`}
    >
      {props.children}
    </span>
  );
}
