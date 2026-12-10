import { GithubLogo, type Icon, Monitor, Moon, Question, Sun } from "@phosphor-icons/react";
import * as Tabs from "@radix-ui/react-tabs";
import { type JSX, useRef } from "react";
import { BrandLockup } from "../brand/BrandMark.tsx";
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
  "h-11 rounded-full px-3 sm:px-4 text-label text-text-2 transition-[color,scale] duration-120 ease-out hover:text-text active:scale-[.97] data-[state=active]:bg-surface data-[state=active]:text-text data-[state=active]:shadow-[0_0_0_1px_var(--line),0_1px_2px_rgb(0_0_0/0.12)]";

/** Trailing controls: 44×44 hit areas that touch (gap-0); the glyph stays 20px. */
const press = "transition-[color,scale] duration-120 ease-out active:scale-[.97]";

export function Header(props: { route: Route }): JSX.Element {
  const { pref, setPref } = useTheme();
  const helpOpen = useAppStore((s) => s.helpOpen);
  const helpButton = useRef<HTMLButtonElement>(null);
  useShortcuts(props.route);
  const tab = props.route.kind === "image" || props.route.kind === "text" ? props.route.kind : "";
  const ThemeIcon = THEME_ICON[pref];
  return (
    <header className="material-bar scroll-edge sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:gap-6 md:px-6">
        <Link href="/" className={`inline-flex h-11 items-center ${press}`}>
          <BrandLockup />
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
              onClick={() => navigate("/convert")}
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
        <div className="ml-auto flex items-center gap-0">
          {/* Phones: the mark needs this 44 px; privacy stays one tap away in the footer. */}
          <Link
            href="/privacy"
            className={`group hidden h-11 min-w-11 items-center justify-center text-caption text-text-2 hover:text-text md:inline-flex ${press}`}
          >
            <span className="inline-flex items-center gap-2 rounded-full md:h-8 md:border md:border-line md:bg-surface-2 md:px-3">
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full bg-accent"
              />
              <span className="sr-only md:not-sr-only">{strings.badge}</span>
            </span>
          </Link>
          <IconButton
            label={strings.theme.label[pref]}
            icon={<ThemeIcon size={20} aria-hidden="true" />}
            onClick={() => setPref(NEXT_THEME[pref])}
          />
          <IconButton
            ref={helpButton}
            data-mount="help-button"
            label={strings.help.button}
            icon={<Question size={20} aria-hidden="true" />}
            aria-haspopup="dialog"
            aria-expanded={helpOpen}
            onClick={() => appStore.getState().setRuntime({ helpOpen: !helpOpen })}
          />
          <ShortcutsDialog returnFocus={helpButton} />
          <a
            href="https://github.com/vidit19sharma/asciilab"
            rel="noreferrer"
            className={`hidden h-11 min-w-11 items-center justify-center gap-2 rounded-10 px-2.5 text-label text-text-2 hover:text-text sm:inline-flex ${press}`}
          >
            <GithubLogo size={20} aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">{strings.github}</span>
          </a>
        </div>
      </div>
    </header>
  );
}
