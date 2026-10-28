import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { installAnalytics } from "./app/analytics.ts";

const root = document.getElementById("root");
if (root === null) throw new Error("#root element missing from index.html");

installAnalytics(import.meta.env, document);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
