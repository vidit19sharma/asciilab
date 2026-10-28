/** Full_Layout bits for the horizontal axis (figfont.txt). */
export const SM_EQUAL = 1;
export const SM_LOWLINE = 2;
export const SM_HIERARCHY = 4;
export const SM_PAIR = 8;
export const SM_BIGX = 16;
export const SM_HARDBLANK = 32;
export const SM_KERN = 64;
export const SM_SMUSH = 128;
const RULES = 63;

const HIERARCHY: readonly string[] = ["|", "/\\", "[]", "{}", "()", "<>"];
const PAIRS: readonly string[] = ["[]", "][", "{}", "}{", "()", ")("];

function hierarchyClass(ch: string): number {
  return HIERARCHY.findIndex((cls) => cls.includes(ch));
}

/**
 * Joins two overlapping sub-characters under `mode` (Full_Layout bits), or returns undefined when
 * they may not smush. Mirrors figlet 2.2.5 `smushem`, minus its glyph-width guard (see render).
 */
export function smushPair(
  left: string,
  right: string,
  mode: number,
  hardblank: string,
): string | undefined {
  if (left === " ") return right;
  if (right === " ") return left;
  if ((mode & SM_SMUSH) === 0) return undefined;
  if ((mode & RULES) === 0) {
    // Universal: visible beats blank/hardblank, otherwise the later character wins.
    if (left === hardblank) return right;
    if (right === hardblank) return left;
    return right;
  }
  if (left === hardblank || right === hardblank) {
    return mode & SM_HARDBLANK && left === right ? left : undefined;
  }
  if (mode & SM_EQUAL && left === right) return left;
  if (mode & SM_LOWLINE) {
    if (left === "_" && "|/\\[]{}()<>".includes(right)) return right;
    if (right === "_" && "|/\\[]{}()<>".includes(left)) return left;
  }
  if (mode & SM_HIERARCHY) {
    const l = hierarchyClass(left);
    const r = hierarchyClass(right);
    if (l >= 0 && r >= 0 && l !== r) return l > r ? left : right;
  }
  if (mode & SM_PAIR && PAIRS.includes(left + right)) return "|";
  if (mode & SM_BIGX) {
    if (left === "/" && right === "\\") return "|";
    if (left === "\\" && right === "/") return "Y";
    if (left === ">" && right === "<") return "X";
  }
  return undefined;
}
