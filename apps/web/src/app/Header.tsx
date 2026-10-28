import { GithubLogo, type Icon, Monitor, Moon, Question, Sun } from "@phosphor-icons/react";
import * as Tabs from "@radix-ui/react-tabs";
import { type JSX, useRef } from "react";
import { ShortcutsDialog } from "../components/ShortcutsDialog.tsx";
import { IconButton } from "../components/ui/Button.tsx";
import { appStore, useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { Link } from "./Link.tsx";
import { navigate, type Route } from "./router.ts";
import { type ThemePref, useTheme } from "./theme.ts";
import { useShortcuts } from "./useShortcuts.ts";

const NEXT_THEME: Record<ThemePref, ThemePref> = { system: "dark", dark: "light", light: "system" };
const THEME_ICON: Record<ThemePref, Icon> = { system: Monitor, dark: Moon, light: Sun };

const tabClass =
  "h-9 rounded-full px-3 sm:px-4 text-label text-text-2 transition-[color,transform] duration-120 ease-out hover:text-text active:scale-[.97] data-[state=active]:bg-surface data-[state=active]:text-text data-[state=active]:shadow-[0_0_0_1px_var(--line),0_1px_2px_rgb(0_0_0/0.12)]";

/** Header icon buttons drop to 36px below `sm` so the bar fits a 360px phone. */
const headerIcon = "max-sm:size-9";

export function Header(props: { route: Route }): JSX.Element {
  const { pref, setPref } = useTheme();
  const helpOpen = useAppStore((s) => s.helpOpen);
  const helpButton = useRef<HTMLButtonElement>(null);
  useShortcuts(props.route);
  const tab = props.route.kind === "image" || props.route.kind === "text" ? props.route.kind : "";
  const ThemeIcon = THEME_ICON[pref];
  return (
    <header className="material-bar sticky top-0 z-30 border-b border-line">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:gap-6 md:px-6">
        <Link href="/" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
          {strings.wordmark}
          <span className="text-accent">{strings.wordmarkDot}</span>
        </Link>
        <Tabs.Root value={tab} activationMode="manual">
          <Tabs.List
            aria-label={strings.tabs.label}
            className="flex rounded-full border border-line bg-surface-2 p-0.5"
          >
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
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/privacy"
            className="inline-flex size-9 items-center justify-center gap-2 rounded-full text-caption text-text-2 transition-colors duration-180 ease-out hover:text-text md:size-auto md:h-8 md:border md:border-line md:bg-surface-2 md:px-3"
          >
            <span
              aria-hidden="true"
              className="inline-block size-2 shrink-0 rounded-full bg-accent"
            />
            <span className="sr-only md:not-sr-only">{strings.badge}</span>
          </Link>
          <IconButton
            label={strings.theme.label[pref]}
            icon={<ThemeIcon size={20} aria-hidden="true" />}
            onClick={() => setPref(NEXT_THEME[pref])}
            className={headerIcon}
          />
          <IconButton
            ref={helpButton}
            data-mount="help-button"
            label={strings.help.button}
            icon={<Question size={20} aria-hidden="true" />}
            aria-haspopup="dialog"
            aria-expanded={helpOpen}
            onClick={() => appStore.getState().setRuntime({ helpOpen: !helpOpen })}
            className={headerIcon}
          />
          <ShortcutsDialog returnFocus={helpButton} />
          <a
            href="https://github.com/vidit19sharma/asciilab"
            rel="noreferrer"
            className="hidden h-11 items-center gap-2 rounded-10 px-2 text-label text-text-2 transition-colors duration-180 ease-out hover:text-text sm:inline-flex"
          >
            <GithubLogo size={20} aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">{strings.github}</span>
          </a>
        </div>
      </div>
    </header>
  );
}
