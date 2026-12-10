import { MODES, type Mode } from "@asciilab/engine";
import { strings } from "../strings.ts";

export type ShortcutAction =
  | "open"
  | "paste"
  | "copyText"
  | "copyAnsi"
  | "download"
  | `mode:${Mode}`
  | "cols:-10"
  | "cols:+10"
  | "invert"
  | "reset"
  | "zoom:in"
  | "zoom:out"
  | "zoom:fit"
  | "help";

export interface ShortcutKeyEvent {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: EventTarget | null;
}

const KEYMAP: Readonly<Record<string, ShortcutAction>> = {
  o: "open",
  v: "paste",
  s: "download",
  "[": "cols:-10",
  "]": "cols:+10",
  i: "invert",
  r: "reset",
  "?": "help",
  "+": "zoom:in",
  "=": "zoom:in",
  "-": "zoom:out",
  "0": "zoom:fit",
  ...Object.fromEntries(MODES.map((m, i) => [String(i + 1), `mode:${m}` as const])),
};

/** Input types that do not take typed text, so shortcuts stay live while they are focused. */
const NON_TEXT_INPUTS = new Set(["range", "checkbox", "radio", "button", "file"]);

function isEditable(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  if (target.closest("[contenteditable]:not([contenteditable='false'])") !== null) return true;
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

const POPUP = "[role='dialog'],[role='alertdialog'],[role='menu'],[role='listbox']";

/** The open popup (dialog, menu, listbox) the target sits in, if any. */
function popupOf(target: EventTarget | null): Element | null {
  return typeof Element !== "undefined" && target instanceof Element ? target.closest(POPUP) : null;
}

/** Pure: which action a keydown triggers, or null (modifier combos and text fields never do). */
export function resolveShortcut(e: ShortcutKeyEvent): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // `c` vs `C` is decided by Shift, not by the reported case (Caps Lock must not flip it).
  const hit = key === "c" ? (e.shiftKey ? "copyAnsi" : "copyText") : (KEYMAP[key] ?? null);
  const popup = popupOf(e.target);
  if (popup === null) return hit;
  // Inside a popup nothing fires, except `?` toggling the help dialog itself shut.
  return hit === "help" && popup.hasAttribute("data-help-dialog") ? hit : null;
}

const k = strings.shortcuts;

export const SHORTCUT_TABLE: ReadonlyArray<{
  keys: string;
  action: ShortcutAction;
  label: string;
}> = [
  { keys: "O", action: "open", label: k.open },
  { keys: "V", action: "paste", label: k.paste },
  { keys: "C", action: "copyText", label: k.copyText },
  { keys: "Shift+C", action: "copyAnsi", label: k.copyAnsi },
  { keys: "S", action: "download", label: k.download },
  ...MODES.map((m, i) => ({ keys: String(i + 1), action: `mode:${m}` as const, label: k.mode(m) })),
  { keys: "[", action: "cols:-10", label: k.colsDown },
  { keys: "]", action: "cols:+10", label: k.colsUp },
  { keys: "I", action: "invert", label: k.invert },
  { keys: "R", action: "reset", label: k.reset },
  { keys: "+", action: "zoom:in", label: strings.zoom.in },
  { keys: "-", action: "zoom:out", label: strings.zoom.out },
  { keys: "0", action: "zoom:fit", label: strings.zoom.fitLabel },
  { keys: "?", action: "help", label: k.help },
];
