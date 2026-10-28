export function installAnalytics(
  env: { PROD: boolean; VITE_CF_BEACON_TOKEN?: string; VITE_ANALYTICS?: string },
  doc: Document,
): boolean {
  const token = env.VITE_CF_BEACON_TOKEN;
  if (!env.PROD || token === undefined || token === "" || env.VITE_ANALYTICS === "0") return false;
  const s = doc.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.dataset.cfBeacon = JSON.stringify({ token });
  doc.head.appendChild(s);
  return true;
}
