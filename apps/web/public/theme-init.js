(() => {
  let pref = "system";
  try {
    const v = localStorage.getItem("asciilab.theme");
    if (v === "dark" || v === "light" || v === "system") pref = v;
  } catch {
    // storage unavailable: fall back to system
  }
  let resolved = pref;
  if (pref === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = resolved;
})();
