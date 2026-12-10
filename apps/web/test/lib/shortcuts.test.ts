import { describe, expect, test } from "vitest";
import {
  resolveShortcut,
  SHORTCUT_TABLE,
  type ShortcutAction,
  type ShortcutKeyEvent,
} from "../../src/lib/shortcuts.ts";

const press = (key: string, extra: Partial<ShortcutKeyEvent> = {}): ShortcutKeyEvent => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: document.body,
  ...extra,
});

const el = (html: string): Element => {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  const target = host.querySelector("[data-t]");
  if (target === null) throw new Error("fixture needs [data-t]");
  return target;
};

describe("resolveShortcut mapping", () => {
  const cases: ReadonlyArray<[string, boolean, ShortcutAction]> = [
    ["o", false, "open"],
    ["O", true, "open"],
    ["v", false, "paste"],
    ["c", false, "copyText"],
    ["C", true, "copyAnsi"],
    ["s", false, "download"],
    ["1", false, "mode:tone"],
    ["2", false, "mode:edge"],
    ["3", false, "mode:braille"],
    ["4", false, "mode:blocks"],
    ["5", false, "mode:glyph"],
    ["+", true, "zoom:in"],
    ["=", false, "zoom:in"],
    ["-", false, "zoom:out"],
    ["0", false, "zoom:fit"],
    ["[", false, "cols:-10"],
    ["]", false, "cols:+10"],
    ["i", false, "invert"],
    ["I", true, "invert"],
    ["r", false, "reset"],
    ["?", true, "help"],
  ];
  test.each(cases)("%s (shift=%s) → %s", (key, shiftKey, action) => {
    expect(resolveShortcut(press(key, { shiftKey }))).toBe(action);
  });

  test("Caps Lock C without Shift copies text, not ANSI", () => {
    expect(resolveShortcut(press("C"))).toBe("copyText");
  });

  test.each(["x", "6", "Enter", "Escape", "{"])("unmapped %s → null", (key) => {
    expect(resolveShortcut(press(key))).toBeNull();
  });

  test("every table row resolves to its own action", () => {
    expect(new Set(SHORTCUT_TABLE.map((r) => r.action)).size).toBe(SHORTCUT_TABLE.length);
  });
});

describe("resolveShortcut suppression", () => {
  test.each(["ctrlKey", "metaKey", "altKey"] as const)("%s held → null", (mod) => {
    expect(resolveShortcut(press("c", { [mod]: true }))).toBeNull();
  });

  test.each([
    ['<input data-t type="text">', "text input"],
    ['<input data-t type="url">', "url input"],
    ["<input data-t>", "untyped input"],
    ["<textarea data-t></textarea>", "textarea"],
    ["<select data-t><option>a</option></select>", "select"],
    ['<div contenteditable="true"><span data-t>x</span></div>', "inside contenteditable"],
  ])("%s (%s) → null", (html) => {
    expect(resolveShortcut(press("2", { target: el(html) }))).toBeNull();
  });

  test.each([
    ['<input data-t type="range">', "range"],
    ['<input data-t type="checkbox">', "checkbox"],
    ['<input data-t type="radio">', "radio"],
    ['<button data-t type="button">b</button>', "button"],
  ])("%s (%s) keeps shortcuts live", (html) => {
    expect(resolveShortcut(press("2", { target: el(html) }))).toBe("mode:edge");
  });

  test.each(["dialog", "alertdialog", "menu", "listbox"])(
    "inside an open %s, app shortcuts are off",
    (role) => {
      const target = el(`<div role="${role}"><div data-t tabindex="-1">x</div></div>`);
      expect(resolveShortcut(press("2", { target }))).toBeNull();
      expect(resolveShortcut(press("i", { target }))).toBeNull();
    },
  );

  test.each(["dialog", "alertdialog", "menu", "listbox"])(
    "inside an open %s that is not help, ? does not stack help on top",
    (role) => {
      const target = el(`<div role="${role}"><button data-t>x</button></div>`);
      expect(resolveShortcut(press("?", { shiftKey: true, target }))).toBeNull();
    },
  );

  test("inside the help dialog, ? still toggles help", () => {
    const target = el('<div role="dialog" data-help-dialog><button data-t>x</button></div>');
    expect(resolveShortcut(press("?", { shiftKey: true, target }))).toBe("help");
  });

  test("inside the help dialog, app shortcuts are off", () => {
    const target = el('<div role="dialog" data-help-dialog><button data-t>x</button></div>');
    expect(resolveShortcut(press("2", { target }))).toBeNull();
  });
});
