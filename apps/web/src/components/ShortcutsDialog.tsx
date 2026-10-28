import * as Dialog from "@radix-ui/react-dialog";
import type { JSX, RefObject } from "react";
import { SHORTCUT_TABLE } from "../lib/shortcuts.ts";
import { appStore, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { buttonClass } from "./OutputPane.tsx";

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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          data-help-dialog=""
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            props.returnFocus.current?.focus();
          }}
          className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(90vw,28rem)] max-h-[90vh] overflow-auto flex flex-col gap-3 p-4 bg-surface border border-line rounded-sm text-text"
        >
          <Dialog.Title className="font-mono text-[11px] uppercase tracking-[0.08em]">
            {t.title}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-muted">{t.note}</Dialog.Description>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-sm">
            {SHORTCUT_TABLE.map((row) => (
              <div key={row.action} className="contents">
                <dt>
                  <kbd className="inline-block min-w-6 px-1.5 py-0.5 text-center font-mono text-xs border border-line-strong rounded-sm bg-bg">
                    {row.keys}
                  </kbd>
                </dt>
                <dd className="self-center">{row.label}</dd>
              </div>
            ))}
          </dl>
          <Dialog.Close className={`${buttonClass} self-end`}>{t.close}</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
