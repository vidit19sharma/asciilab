import * as Dialog from "@radix-ui/react-dialog";
import type { JSX } from "react";
import { strings } from "../strings.ts";
import { buttonClass } from "./OutputPane.tsx";

export function CopyFallbackDialog(props: {
  text: string | null;
  onClose: () => void;
}): JSX.Element {
  return (
    <Dialog.Root open={props.text !== null} onOpenChange={(open) => open || props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const area = (e.currentTarget as HTMLElement).querySelector("textarea");
            area?.focus();
            area?.select();
          }}
          className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(90vw,48rem)] flex flex-col gap-3 p-4 bg-surface border border-line rounded-sm text-text"
        >
          <Dialog.Title className="font-mono text-[11px] uppercase tracking-[0.08em]">
            {strings.export.fallbackTitle}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted">
            {strings.export.fallbackBody}
          </Dialog.Description>
          <textarea
            readOnly
            value={props.text ?? ""}
            rows={12}
            aria-label={strings.export.fallbackTitle}
            className="w-full font-mono text-xs leading-none whitespace-pre p-2 bg-bg border border-line rounded-sm"
          />
          <Dialog.Close className={`${buttonClass} self-end`}>
            {strings.export.fallbackClose}
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
