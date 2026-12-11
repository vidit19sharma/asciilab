import type { ComponentProps, JSX, ReactNode } from "react";

/** Sentence-case control label (DESIGN.md `text-label`). */
export const labelClass = "text-label text-text-2";

const VARIANT = {
  primary:
    "bg-accent text-accent-ink hover:brightness-110 disabled:bg-surface-2 disabled:shadow-[inset_0_0_0_1px_var(--line)] aria-disabled:bg-surface-2 aria-disabled:shadow-[inset_0_0_0_1px_var(--line)]",
  secondary:
    "border border-line-strong bg-surface-2 text-text shadow-hairline hover:border-control disabled:border-line disabled:shadow-none aria-disabled:border-line aria-disabled:shadow-none",
  ghost: "text-text-2 hover:bg-surface-2 hover:text-text",
  icon: "text-text-2 hover:bg-surface-2 hover:text-text",
} as const;

/* Coarse pointers: `sm` grows to the 44 px touch minimum. */
const SIZE = { sm: "h-9 px-3 pointer-coarse:h-11", md: "h-11 px-4" } as const;
const SQUARE = { sm: "size-9 pointer-coarse:size-11", md: "size-11" } as const;

export type ButtonVariant = keyof typeof VARIANT;
export type ButtonSize = keyof typeof SIZE;

const base =
  "inline-flex items-center justify-center gap-2 rounded-10 text-label whitespace-nowrap select-none transition-[scale,background-color,color,border-color] duration-120 ease-out active:scale-[.97] disabled:pointer-events-none disabled:text-text-3 aria-disabled:pointer-events-none aria-disabled:text-text-3";
/* Disabled = explicit tokens, never opacity: text-3 stays ≥ 4.5:1 on surface-2 in both themes.
 * `aria-disabled` looks the same but stays focusable; its click handler must ignore the click. */

/** `Button`'s classes, for links that must look identical to it (home CTAs). */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "sm"): string {
  const box = variant === "icon" ? SQUARE[size] : SIZE[size];
  return `${base} ${box} ${VARIANT[variant]}`;
}

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "sm",
  className = "",
  type = "button",
  ...rest
}: ButtonProps): JSX.Element {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

/** Short label below `sm`, full from `sm`; the button's `aria-label` must be the full one. */
export function ResponsiveLabel(props: { short: string; full: string }): JSX.Element {
  return (
    <>
      <span className="sm:hidden">{props.short}</span>
      <span className="hidden sm:inline">{props.full}</span>
    </>
  );
}

/** Icon-only below `sm` (square, 44 px on touch): hide the label span with `max-sm:hidden`. */
export const iconOnlyBelowSm = "max-sm:w-9 max-sm:px-0 max-sm:pointer-coarse:w-11";

export interface IconButtonProps
  extends Omit<ComponentProps<"button">, "aria-label" | "title" | "children"> {
  /** Accessible name; also shown as the tooltip. */
  label: string;
  icon: ReactNode;
  size?: ButtonSize;
}

/** Icon-only button: the label is mandatory and becomes both `aria-label` and `title`. */
export function IconButton({
  label,
  icon,
  size = "md",
  className = "",
  type = "button",
  ...rest
}: IconButtonProps): JSX.Element {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`${base} ${SQUARE[size]} ${VARIANT.icon} ${className}`}
      {...rest}
    >
      {icon}
    </button>
  );
}
