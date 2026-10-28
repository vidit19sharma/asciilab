import { useEffect } from "react";

export function siteUrl(): string {
  return (import.meta.env.VITE_SITE_URL ?? "").replace(/\/+$/, "");
}

export function usePageMeta(title: string): void {
  useEffect(() => {
    document.title = title === "asciilab" ? "asciilab" : `${title} — asciilab`;
    const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (link !== null) link.href = `${siteUrl()}${window.location.pathname}`;
  }, [title]);
}
