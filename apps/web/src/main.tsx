import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, preloadRoute } from "./app/App.tsx";
import { installAnalytics } from "./app/analytics.ts";
import { redirectLegacyQuery } from "./app/router.ts";

const root = document.getElementById("root");
if (root === null) throw new Error("#root element missing from index.html");

// Before any route is read: old `/?<query>` share links become `/convert?<query>` (spec §3.2).
redirectLegacyQuery(window.location, window.history);
preloadRoute(window.location.pathname);
installAnalytics(import.meta.env, document);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
