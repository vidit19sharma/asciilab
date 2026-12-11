import { X } from "@phosphor-icons/react";
import type { JSX, ReactNode } from "react";
import { Drawer } from "vaul";
import { strings } from "../../strings.ts";
import { IconButton } from "./Button.tsx";

export interface SheetProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  /** Header actions, rendered between the title and Close (one header row). */
  actions?: ReactNode;
  /** Runs instead of Radix's focus restore when the sheet closes (call preventDefault to own it). */
  onCloseAutoFocus?: (event: Event) => void;
  /** Runs when the sheet opens; vaul skips Radix's auto-focus, so focus stays put unless this moves it. */
  onOpenAutoFocus?: (event: Event) => void;
  /** Snap heights (fractions of the viewport); `null` sizes the sheet to its content (≤ 92 dvh). */
  snapPoints?: number[] | null;
  children: ReactNode;
}

const SNAP_POINTS: number[] = [0.55, 0.92];

/**
 * Bottom sheet (vaul on Radix Dialog): drag to resize or dismiss with momentum, snaps at 55 % and
 * 92 % of the viewport (or sizes to its content), scrolls its own body. While one is open
 * the docked export bar behind it hides (index.css, `.export-dock`). Reduced motion turns the slide into a fade (index.css).
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  actions,
  onCloseAutoFocus,
  onOpenAutoFocus,
  snapPoints = SNAP_POINTS,
  children,
}: SheetProps): JSX.Element {
  const snaps = snapPoints === null ? {} : { snapPoints, fadeFromIndex: 0 };
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} {...snaps} modal>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <Drawer.Content
          aria-describedby={undefined}
          {...(onCloseAutoFocus === undefined ? {} : { onCloseAutoFocus })}
          {...(onOpenAutoFocus === undefined ? {} : { onOpenAutoFocus })}
          className={`sheet fixed inset-x-0 bottom-0 z-50 flex ${snapPoints === null ? "max-h-[92dvh]" : "h-[92dvh]"} flex-col material-sheet rounded-t-20 text-text shadow-popover outline-none`}
        >
          <Drawer.Handle className="sheet-handle mt-2" />
          <div className="flex items-center justify-between gap-3 py-1 pr-2 pl-5">
            <Drawer.Title className="text-h3">{title}</Drawer.Title>
            <div className="ml-auto flex items-center">{actions}</div>
            <Drawer.Close asChild>
              <IconButton label={strings.close} icon={<X size={20} aria-hidden="true" />} />
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(.75rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
