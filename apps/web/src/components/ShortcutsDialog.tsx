import * as Dialog from "@radix-ui/react-dialog";
import type { JSX, RefObject } from "react";
import { SHORTCUT_TABLE } from "../lib/shortcuts.ts";
import { appStore, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Button } from "./ui/Button.tsx";
import { Kbd } from "./ui/Kbd.tsx";

const t = strings.help;

/** `returnFocus` is the `?` button: it is not a Dialog.Trigger, so Radix cannot restore focus itself. */
export function ShortcutsDialog(props: {
  returnFocus: RefObject<HTMLButtonElement | null>;
}): JSX.Element {
  const open = useAppStore((s) => s.helpOpen);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => appStore.getState().setRuntime({ helpOpen: next })}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          data-help-dialog=""
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            props.returnFocus.current?.focus();
          }}
          className="anim-pop fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(calc(100vw-2rem),28rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-auto rounded-20 border border-line bg-surface p-6 text-text shadow-popover"
        >
          <div className="flex flex-col gap-1">
            <Dialog.Title className="text-h3">{t.title}</Dialog.Title>
            <Dialog.Description className="text-caption text-text-2">{t.note}</Dialog.Description>
          </div>
          <dl className="grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-2.5 text-body">
            {SHORTCUT_TABLE.map((row) => (
              <div key={row.action} className="contents">
                <dt>
                  <Kbd>{row.keys}</Kbd>
                </dt>
                <dd className="text-text-2">{row.label}</dd>
              </div>
            ))}
          </dl>
          <Dialog.Close asChild>
            <Button className="self-end">{t.close}</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
