/** Which inspector `/` shows. A UI preference: never in the URL, never touched by Reset all. */
export type InspectorMode = "simple" | "pro";

export const INSPECTOR_KEY = "asciilab.inspector";

export function readInspector(): InspectorMode {
  try {
    return localStorage.getItem(INSPECTOR_KEY) === "pro" ? "pro" : "simple";
  } catch {
    return "simple";
  }
}

export function writeInspector(mode: InspectorMode): void {
  try {
    localStorage.setItem(INSPECTOR_KEY, mode);
  } catch {
    // storage unavailable (private mode / disabled): the choice lives for this page only
  }
}
