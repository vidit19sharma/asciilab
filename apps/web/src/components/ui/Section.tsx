import { ArrowCounterClockwise, CaretDown } from "@phosphor-icons/react";
import { type JSX, type ReactNode, useId } from "react";
import type { SectionName } from "../../state/sections.ts";
import { useAppStore } from "../../state/store.ts";
import { strings } from "../../strings.ts";
import { IconButton } from "./Button.tsx";

export interface SectionProps {
  name: SectionName;
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}

/** A collapsible inspector group. Reset sits outside the summary so it never toggles the group. */
export function Section({ name, title, children, defaultOpen = true }: SectionProps): JSX.Element {
  const id = useId();
  const resetSection = useAppStore((s) => s.resetSection);
  return (
    <section aria-labelledby={id} data-section={name} className="border-t border-line">
      <details open={defaultOpen} className="section group relative px-3 pb-4">
        <summary className="-mx-1.5 flex h-12 cursor-pointer list-none items-center gap-2 rounded-10 pr-12 pl-1.5 select-none transition-[background-color,transform] duration-120 ease-out hover:bg-surface-2 active:scale-[.97] [&::-webkit-details-marker]:hidden">
          <h3 id={id} className="text-label font-semibold text-text">
            {title}
          </h3>
          <CaretDown
            size={16}
            weight="bold"
            aria-hidden="true"
            className="text-text-3 -rotate-90 transition-transform duration-180 ease-out group-open:rotate-0"
          />
        </summary>
        <IconButton
          label={strings.controls.resetSection(title)}
          icon={<ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />}
          size="sm"
          onClick={() => resetSection(name)}
          className="section-reset absolute top-1.5 right-1.5"
        />
        <div className="flex flex-col gap-4">{children}</div>
      </details>
    </section>
  );
}
