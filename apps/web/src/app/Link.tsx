import type { JSX, MouseEvent, ReactNode } from "react";
import { navigate } from "./router.ts";

export function Link(props: {
  href: string;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  const onClick = (e: MouseEvent<HTMLAnchorElement>): void => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(props.href);
  };
  return (
    <a href={props.href} className={props.className} onClick={onClick}>
      {props.children}
    </a>
  );
}
