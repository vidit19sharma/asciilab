import { type JSX, type ReactNode, useId } from "react";
import type { SectionName } from "../../state/sections.ts";
import { useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { Button, labelClass } from "./Button.tsx";

export interface SectionProps {
  name: SectionName;
  title: string;
  children: ReactNode;
}

export function Section({ name, title, children }: SectionProps): JSX.Element {
  const id = useId();
  const resetSection = useAppStore((s) => s.resetSection);
  return (
    <section
      aria-labelledby={id}
      data-section={name}
      className="flex flex-col gap-3 px-3 py-3 border-t border-line"
    >
      <div className="flex items-center justify-between">
        <h2 id={id} className={`${labelClass} text-text`}>
          {title}
        </h2>
        <Button
          variant="ghost"
          aria-label={strings.controls.resetSection(title)}
          onClick={() => resetSection(name)}
          className="text-muted hover:text-text"
        >
          {strings.controls.reset}
        </Button>
      </div>
      {children}
    </section>
  );
}
