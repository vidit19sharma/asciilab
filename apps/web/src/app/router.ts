import { useSyncExternalStore } from "react";

export type Route =
  | { kind: "image" }
  | { kind: "text" }
  | { kind: "privacy" }
  | { kind: "about" }
  | { kind: "notFound"; path: string };

export function matchRoute(pathname: string): Route {
  const p = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  switch (p) {
    case "/":
      return { kind: "image" };
    case "/text":
      return { kind: "text" };
    case "/privacy":
      return { kind: "privacy" };
    case "/about":
      return { kind: "about" };
    default:
      return { kind: "notFound", path: pathname };
  }
}

const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("popstate", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("popstate", cb);
  };
}

export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  window.history.pushState(null, "", path);
  window.scrollTo(0, 0);
  for (const cb of listeners) cb();
}

const getPath = (): string => window.location.pathname;

export function useRoute(): Route {
  const path = useSyncExternalStore(subscribe, getPath, getPath);
  return matchRoute(path);
}
