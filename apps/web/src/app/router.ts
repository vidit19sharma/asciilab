import { useSyncExternalStore } from "react";

export type Route =
  | { kind: "home" }
  | { kind: "image" }
  | { kind: "text" }
  | { kind: "privacy" }
  | { kind: "about" }
  | { kind: "notFound"; path: string };

export function matchRoute(pathname: string): Route {
  const p = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  switch (p) {
    case "/":
      return { kind: "home" };
    case "/convert":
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

/** `/?<query>` (old share links) → `/convert?<query>`, query and hash preserved byte for byte. */
export function redirectLegacyQuery(
  loc: Pick<Location, "pathname" | "search" | "hash">,
  hist: Pick<History, "replaceState">,
): boolean {
  if (loc.pathname !== "/") return false;
  const keys = [...new URLSearchParams(loc.search).keys()];
  if (keys.every((k) => k === "demo")) return false; // bare `/`, `/?`, or the `?demo=N` QA override
  // ponytail: any non-`demo` key redirects, even unknown ones; useUrlSync ignores what it can't parse
  hist.replaceState(null, "", `/convert${loc.search}${loc.hash}`);
  return true;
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
