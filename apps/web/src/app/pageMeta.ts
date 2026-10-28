import { useEffect } from "react";

export function siteUrl(): string {
  return (import.meta.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");
}

export function usePageMeta(title: string, indexable = true): void {
  useEffect(() => {
    // Workspace titles already carry the brand (they mirror index.html for crawlers).
    document.title = title.endsWith("asciilab") ? title : `${title} — asciilab`;
    const head = document.head;
    const canonical = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const robots = head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!indexable) {
      canonical?.remove();
      if (robots === null) {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex";
        head.appendChild(meta);
      }
      return;
    }
    robots?.remove();
    const link = canonical ?? head.appendChild(document.createElement("link"));
    link.rel = "canonical";
    link.href = `${siteUrl()}${window.location.pathname}`;
  }, [title, indexable]);
}
