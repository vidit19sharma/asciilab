import { useEffect } from "react";
import { resolveShortcut, type ShortcutAction } from "../lib/shortcuts.ts";
import { appStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { loadBlob } from "./controller.ts";
import type { Route } from "./router.ts";

const MIN_COLS = 8;
const MAX_COLS = 400;

/** Stable ids on the controls a shortcut reuses, so every shortcut goes through the same UI path. */
const click = (id: string): void => document.getElementById(id)?.click();

async function pasteImage(): Promise<void> {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (type !== undefined) return await loadBlob(await item.getType(type), "pasted-image.png");
    }
  } catch {
    // Async clipboard read is denied or missing: the native paste event (SourcePanel) still works.
  }
  appStore.getState().setRuntime({ flash: strings.shortcuts.pasteHint });
}

function run(action: Exclude<ShortcutAction, "help">): void {
  const s = appStore.getState();
  const { cols, invert } = s.settings.options;
  switch (action) {
    case "open":
      click("file-input");
      break;
    case "paste":
      void pasteImage();
      break;
    case "copyText":
      click("copy-text");
      break;
    case "copyAnsi":
      click("copy-ansi");
      break;
    case "download":
      click("download-trigger");
      break;
    case "mode:tone":
      s.setOptions({ mode: "tone" });
      break;
    case "mode:edge":
      s.setOptions({ mode: "edge" });
      break;
    case "mode:braille":
      s.setOptions({ mode: "braille" });
      break;
    case "mode:blocks":
      s.setOptions({ mode: "blocks" });
      break;
    case "mode:glyph":
      s.setOptions({ mode: "glyph" });
      break;
    case "cols:-10":
      s.setOptions({ cols: Math.max(MIN_COLS, cols - 10) });
      break;
    case "cols:+10":
      s.setOptions({ cols: Math.min(MAX_COLS, cols + 10) });
      break;
    case "invert":
      s.setOptions({ invert: !invert });
      break;
    case "reset":
      s.resetRender();
      break;
    case "zoom:in":
      click("zoom-in");
      break;
    case "zoom:out":
      click("zoom-out");
      break;
    case "zoom:fit":
      click("zoom-fit");
      break;
    default: {
      const unreachable: never = action;
      throw new Error(`unknown shortcut ${String(unreachable)}`);
    }
  }
}

/** Global keydown → shortcut. `?` works on every page; the rest only on the image converter. */
export function useShortcuts(route: Route): void {
  const imageRoute = route.kind === "image";
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const action = resolveShortcut(e);
      if (action === null) return;
      if (action === "help") {
        e.preventDefault();
        const s = appStore.getState();
        s.setRuntime({ helpOpen: !s.helpOpen });
        return;
      }
      if (!imageRoute) return;
      e.preventDefault();
      run(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [imageRoute]);
}
