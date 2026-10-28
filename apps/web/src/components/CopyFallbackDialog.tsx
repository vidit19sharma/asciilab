import * as Dialog from "@radix-ui/react-dialog";
import type { JSX } from "react";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";

export function CopyFallbackDialog(props: {
  text: string | null;
  onClose: () => void;
}): JSX.Element {
  return (
    <Dialog.Root open={props.text !== null} onOpenChange={(open) => open || props.onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const area = (e.currentTarget as HTMLElement).querySelector("textarea");
            area?.focus();
            area?.select();
          }}
          className="anim-pop fixed top-1/2 left-1/2 z-50 flex w-[min(90vw,48rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-20 border border-line bg-surface p-5 text-text shadow-popover"
        >
          <Dialog.Title className="text-h3">{strings.export.fallbackTitle}</Dialog.Title>
          <Dialog.Description className="text-body text-text-2">
            {strings.export.fallbackBody}
          </Dialog.Description>
          <textarea
            readOnly
            value={props.text ?? ""}
            rows={12}
            aria-label={strings.export.fallbackTitle}
            className="w-full whitespace-pre rounded-10 border border-control bg-bg p-3 font-mono text-xs leading-[1.2] text-text"
          />
          <Dialog.Close asChild>
            <Button className="self-end">{strings.export.fallbackClose}</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
