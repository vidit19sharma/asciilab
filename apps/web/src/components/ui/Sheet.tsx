import { X } from "@phosphor-icons/react";
import type { JSX, ReactNode } from "react";
import { Drawer } from "vaul";
import { strings } from "../../strings.ts";
import { IconButton } from "./Button.tsx";

export interface SheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  children: ReactNode;
}

const SNAP_POINTS: (number | string)[] = [0.55, 0.92];

/**
 * Bottom sheet (vaul on Radix Dialog): drag to resize or dismiss with momentum, snaps at 55 % and
 * 92 % of the viewport, scrolls its own body. Reduced motion turns the slide into a fade (index.css).
 */
export function Sheet({ open, onOpenChange, title, children }: SheetProps): JSX.Element {
  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      snapPoints={SNAP_POINTS}
      fadeFromIndex={0}
      modal
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Drawer.Content
          aria-describedby={undefined}
          className="sheet fixed inset-x-0 bottom-0 z-50 flex h-[92dvh] flex-col rounded-t-20 border-t border-line bg-surface text-text shadow-popover outline-none"
        >
          <Drawer.Handle className="sheet-handle mt-2" />
          <div className="flex items-center justify-between gap-3 py-1 pr-2 pl-5">
            <Drawer.Title className="text-h3">{title}</Drawer.Title>
            <Drawer.Close asChild>
              <IconButton label={strings.close} icon={<X size={20} aria-hidden="true" />} />
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
