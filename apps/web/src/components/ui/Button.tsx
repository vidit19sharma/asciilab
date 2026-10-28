import type { ButtonHTMLAttributes, JSX } from "react";

export const labelClass = "font-mono text-[11px] uppercase tracking-[0.08em] text-muted";

const VARIANT = {
  outline: "border border-line hover:border-line-strong",
  ghost: "border border-transparent hover:border-line",
} as const;

const SIZE = { sm: "h-8 px-3" } as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
}

export function Button({
  variant = "outline",
  size = "sm",
  className = "",
  type = "button",
  ...rest
}: ButtonProps): JSX.Element {
  return (
    <button
      type={type}
      className={`${SIZE[size]} font-mono text-[11px] uppercase tracking-[0.08em] rounded-sm text-text disabled:opacity-50 ${VARIANT[variant]} ${className}`}
      {...rest}
    />
  );
}
