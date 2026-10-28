import { CaretUpDown, Check } from "@phosphor-icons/react";
import * as RadixSelect from "@radix-ui/react-select";
import { type JSX, useId } from "react";
import { labelClass } from "./Button.tsx";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  hint?: string;
}

export interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange(value: T): void;
  /** Keep the label for assistive tech only (a section title already names the control). */
  hideLabel?: boolean;
  /** Id of a hint element describing the control (omit when none is shown). */
  describedBy?: string | undefined;
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  describedBy,
}: SelectProps<T>): JSX.Element {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className={hideLabel ? "sr-only" : labelClass}>
        {label}
      </span>
      <RadixSelect.Root
        value={value}
        onValueChange={(v) => {
          const hit = options.find((o) => o.value === v);
          if (hit !== undefined) onChange(hit.value);
        }}
      >
        <RadixSelect.Trigger
          aria-labelledby={id}
          aria-describedby={describedBy}
          className="flex h-11 items-center justify-between gap-2 rounded-10 border border-line-strong bg-surface-2 px-3 text-label text-text shadow-hairline transition-[border-color,transform] duration-120 ease-out hover:border-control active:scale-[.99] data-[state=open]:border-control"
        >
          <RadixSelect.Value />
          <RadixSelect.Icon className="text-text-2">
            <CaretUpDown size={16} weight="bold" aria-hidden="true" />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={6}
            className="anim-pop z-50 min-w-(--radix-select-trigger-width) max-h-(--radix-select-content-available-height) origin-(--radix-select-content-transform-origin) overflow-auto rounded-14 border border-line bg-surface p-1 shadow-popover"
          >
            <RadixSelect.Viewport>
              {options.map((o) => (
                <RadixSelect.Item
                  key={o.value}
                  value={o.value}
                  {...(o.disabled === undefined ? {} : { disabled: o.disabled })}
                  {...(o.hint === undefined ? {} : { title: o.hint })}
                  className="flex h-9 cursor-default items-center justify-between gap-3 rounded-10 px-2.5 text-label text-text outline-none data-highlighted:bg-surface-2 data-[state=checked]:text-accent data-disabled:opacity-50"
                >
                  <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                  <RadixSelect.ItemIndicator>
                    <Check size={16} weight="bold" aria-hidden="true" />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
    </div>
  );
}
