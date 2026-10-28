import * as Tabs from "@radix-ui/react-tabs";
import { type JSX, useRef } from "react";
import { ShortcutsDialog } from "../components/ShortcutsDialog.tsx";
import { appStore, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Link } from "./Link.tsx";
import { navigate, type Route } from "./router.ts";
import { type ThemePref, useTheme } from "./theme.ts";
import { useShortcuts } from "./useShortcuts.ts";

const NEXT_THEME: Record<ThemePref, ThemePref> = { system: "dark", dark: "light", light: "system" };

const tabClass =
  "h-12 px-3 border-b-2 border-transparent text-muted hover:text-text data-[state=active]:border-accent data-[state=active]:text-text";

export function Header(props: { route: Route }): JSX.Element {
  const { pref, setPref } = useTheme();
  const helpOpen = useAppStore((s) => s.helpOpen);
  const helpButton = useRef<HTMLButtonElement>(null);
  useShortcuts(props.route);
  const tab = props.route.kind === "image" || props.route.kind === "text" ? props.route.kind : "";
  return (
    <header className="border-b border-line bg-surface">
      <div className="max-w-screen-2xl mx-auto px-4 min-h-12 flex flex-wrap items-center gap-x-6 gap-y-1">
        <Link href="/" className="font-mono font-semibold text-text">
          {strings.wordmark}
          <span className="text-accent">{strings.wordmarkDot}</span>
        </Link>
        <Tabs.Root value={tab} activationMode="manual">
          <Tabs.List aria-label={strings.tabs.label} className="flex">
            <Tabs.Trigger
              value="image"
              aria-controls="main"
              className={tabClass}
              onClick={() => navigate("/")}
            >
              {strings.tabs.image}
            </Tabs.Trigger>
            <Tabs.Trigger
              value="text"
              aria-controls="main"
              className={tabClass}
              onClick={() => navigate("/text")}
            >
              {strings.tabs.text}
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs.Root>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <Link href="/privacy" className="flex items-center gap-2 text-muted hover:text-text">
            <span aria-hidden="true" className="inline-block size-2 rounded-full bg-accent" />
            <span className="hidden sm:inline">{strings.badge}</span>
            <span className="sm:hidden">{strings.badgeShort}</span>
          </Link>
          <button
            type="button"
            aria-label={strings.theme.label[pref]}
            title={strings.theme.label[pref]}
            onClick={() => setPref(NEXT_THEME[pref])}
            className="font-mono size-8 text-text border border-line rounded-sm hover:border-line-strong"
          >
            {strings.theme.glyph[pref]}
          </button>
          <button
            ref={helpButton}
            type="button"
            data-mount="help-button"
            aria-label={strings.help.button}
            title={strings.help.button}
            aria-haspopup="dialog"
            aria-expanded={helpOpen}
            onClick={() => appStore.getState().setRuntime({ helpOpen: !helpOpen })}
            className="font-mono size-8 text-text border border-line rounded-sm hover:border-line-strong"
          >
            ?
          </button>
          <ShortcutsDialog returnFocus={helpButton} />
          <a
            href="https://github.com/vidit19sharma/asciilab"
            rel="noreferrer"
            className="text-muted hover:text-text"
          >
            {strings.github}
          </a>
        </div>
      </div>
    </header>
  );
}
