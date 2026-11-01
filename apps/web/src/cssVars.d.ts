import "react";

declare module "react" {
  interface CSSProperties {
    /** Art box aspect ratio (natural width / height). */
    "--ar"?: number;
    /** Grid columns of the `<pre>` inside an art box; sizes its glyphs. */
    "--cols"?: number;
  }
}
