import { figletToCells } from "@asciilab/engine";
import { beforeEach, expect, test } from "vitest";
import {
  activeBaseName,
  activeCells,
  activeColorMode,
  activeError,
  activeNotice,
  activeRenderMs,
  activeStatus,
  activeStatusLabel,
  appStore,
} from "../../src/state/store.ts";

const st = () => appStore.getState();
const image = figletToCells(["img"]);
const banner = figletToCells(["ban", "ner"]);

beforeEach(() => {
  st().resetAll();
  appStore.setState({ tab: "image", cells: image, bannerCells: banner, source: null });
});

test("activeCells picks the image render on / and the banner on /text", () => {
  expect(activeCells(st())).toBe(image);
  appStore.setState({ tab: "text" });
  expect(activeCells(st())).toBe(banner);
});

test("activeColorMode follows the image options on / and is none on /text", () => {
  st().setOptions({ colorMode: "fg" });
  expect(activeColorMode(st())).toBe("fg");
  appStore.setState({ tab: "text" });
  expect(activeColorMode(st())).toBe("none");
});

test("activeBaseName uses the source name on / and 'banner' on /text", () => {
  appStore.setState({
    source: {
      name: "cat.png",
      width: 1,
      height: 1,
      originalWidth: 1,
      originalHeight: 1,
      thumbnailUrl: null,
    },
  });
  expect(activeBaseName(st())).toBe("cat.png");
  appStore.setState({ tab: "text" });
  expect(activeBaseName(st())).toBe("banner");
});

test("activeStatusLabel shows the render mode on / and the FIGlet font on /text", () => {
  st().setOptions({ mode: "braille" });
  st().setSettings({ banner: { ...st().settings.banner, font: "slant" } });
  expect(activeStatusLabel(st())).toBe("braille");
  appStore.setState({ tab: "text" });
  expect(activeStatusLabel(st())).toBe("slant");
});

test("activeRenderMs shows the image time on / and the banner time on /text", () => {
  appStore.setState({ renderMs: 40, bannerMs: 2 });
  expect(activeRenderMs(st())).toBe(40);
  appStore.setState({ tab: "text" });
  expect(activeRenderMs(st())).toBe(2);
});

test("image status, notice and error are hidden on /text", () => {
  appStore.setState({ status: "loading", notice: "n", error: "e" });
  expect([activeStatus(st()), activeNotice(st()), activeError(st())]).toEqual([
    "loading",
    "n",
    "e",
  ]);
  appStore.setState({ tab: "text" });
  expect([activeStatus(st()), activeNotice(st()), activeError(st())]).toEqual(["idle", null, null]);
});
