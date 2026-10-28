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
          className="h-8 px-2 flex items-center justify-between gap-2 rounded-sm border border-line bg-bg font-mono text-xs text-text hover:border-line-strong"
        >
          <RadixSelect.Value />
          <RadixSelect.Icon className="text-muted" aria-hidden="true">
            ▾
          </RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={4}
            className="z-50 min-w-(--radix-select-trigger-width) max-h-(--radix-select-content-available-height) overflow-auto rounded-sm border border-line-strong bg-surface py-1"
          >
            <RadixSelect.Viewport>
              {options.map((o) => (
                <RadixSelect.Item
                  key={o.value}
                  value={o.value}
                  {...(o.disabled === undefined ? {} : { disabled: o.disabled })}
                  {...(o.hint === undefined ? {} : { title: o.hint })}
                  className="px-2 h-7 flex items-center font-mono text-xs text-text outline-none cursor-default data-highlighted:bg-line data-[state=checked]:text-accent data-disabled:opacity-50"
                >
                  <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
    </div>
  );
}
