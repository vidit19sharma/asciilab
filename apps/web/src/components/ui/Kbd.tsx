import type { JSX, ReactNode } from "react";

export function Kbd(props: { children: ReactNode }): JSX.Element {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-6 border border-line-strong bg-surface-2 px-1.5 font-mono text-xs text-text shadow-[inset_0_-1px_0_var(--line-strong)]">
      {props.children}
    </kbd>
  );
}
