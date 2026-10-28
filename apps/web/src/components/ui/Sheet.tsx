import { X } from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
import type { JSX, ReactNode } from "react";
import { strings } from "../../strings.ts";
import { IconButton } from "./Button.tsx";

export interface SheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  children: ReactNode;
}

/** Bottom sheet (Radix Dialog): rises from the bottom edge, scrolls its own body. */
export function Sheet({ open, onOpenChange, title, children }: SheetProps): JSX.Element {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="anim-sheet fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-20 border-t border-line bg-surface text-text shadow-popover"
        >
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-line-strong" />
          <div className="flex items-center justify-between gap-3 py-1 pr-2 pl-5">
            <Dialog.Title className="text-h3">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label={strings.close} icon={<X size={20} aria-hidden="true" />} />
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
