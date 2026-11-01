import {
  type JSX,
  lazy,
  type ReactNode,
  type Ref,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { Mascot } from "../mascot/Mascot.tsx";
import { useMascotMood } from "../mascot/useMascotMood.ts";
import { About } from "../pages/About.tsx";
import { NotFound } from "../pages/NotFound.tsx";
import { Privacy } from "../pages/Privacy.tsx";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { pickDemo, sessionStore } from "./demoPick.ts";
import { ErrorBoundary } from "./ErrorBoundary.tsx";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { usePageMeta } from "./pageMeta.ts";
import { matchRoute, type Route, useRoute } from "./router.ts";
import { useMediaQuery, WIDE_QUERY } from "./useMediaQuery.ts";

// The FIGlet fonts are the bulk of the bundle; keep them off the `/` critical path.
const loadText = () =>
  import("../workspaces/TextWorkspace.tsx").then((m) => ({ default: m.TextWorkspace }));
const TextWorkspace = lazy(loadText);

// Each page is its own chunk: converter code never loads on `/`, home code never on `/convert`.
const loadHome = () => import("../pages/home/Home.tsx");
const Home = lazy(() => loadHome().then((m) => ({ default: m.Home })));
const loadImage = () => import("../workspaces/ImageWorkspace.tsx");
const ImageWorkspace = lazy(() => loadImage().then((m) => ({ default: m.ImageWorkspace })));

/**
 * The converter's demo fetch (its LCP input) starts at boot instead of after the lazy chunk.
 * pickDemo stores the pose, so the controller's own pickDemo later reads the same one; without
 * storage it would re-roll, so nothing is warmed. `as=fetch` + CORS matches the controller's fetch().
 */
function preloadDemo(): void {
  const store = sessionStore();
  if (store === null) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "fetch";
  link.crossOrigin = "anonymous";
  link.fetchPriority = "high";
  link.href = `/demo/${pickDemo(window.location.search, store, Math.random)}.png`;
  document.head.append(link);
}

/** Starts the current route's chunk at boot, in parallel with React's first render (§9.1). */
export function preloadRoute(path: string): void {
  switch (matchRoute(path).kind) {
    case "home":
      loadHome().catch(() => undefined); // lazy() retries; the ErrorBoundary reports (D19)
      return;
    case "image":
      loadImage().catch(() => undefined);
      preloadDemo();
      return;
    case "text":
    case "privacy":
    case "about":
    case "notFound":
      return;
  }
}

/** One viewport tall: the footer stays below the fold until the page swaps in (no visible shift). */
function RouteFallback(): JSX.Element {
  return (
    <div role="status" aria-busy="true" className="min-h-dvh">
      <span className="sr-only">{strings.status.loading}</span>
    </div>
  );
}

/** Same grid and stage height as TextWorkspace, so the chunk swaps in without a layout shift. */
export function TextWorkspaceSkeleton(): JSX.Element {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="text-skeleton"
      className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 pb-16 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      <span className="sr-only">{strings.status.loading}</span>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="stage relative min-h-[18rem] overflow-hidden rounded-20 lg:min-h-[24rem]">
          <div aria-hidden="true" className="stage-dots absolute inset-0" />
          <Mascot
            mood="working"
            size={40}
            className="pointer-events-none absolute inset-0 m-auto h-max w-max text-[7px]"
          />
        </div>
        <div className="min-h-5" />
        {/* Real toolbar: two rows below sm, one above; coarse pointers grow its buttons to 44 px. */}
        <div
          aria-hidden="true"
          className="h-[98px] rounded-14 border border-line pointer-coarse:h-[114px] sm:h-14 sm:pointer-coarse:h-[62px]"
        />
      </div>
      <div
        aria-hidden="true"
        className="h-[786px] self-start lg:h-[778px] rounded-14 border border-line bg-surface shadow-hairline"
      />
    </div>
  );
}

// The landing sits below the fold and renders its engine dither sample on the main
// thread. Its chunk is prefetched once the demo render (the LCP) has landed and the browser is
// idle; it mounts only when the user scrolls or it enters the viewport, so neither the download
// nor the sample renders compete with the demo render.
const loadLanding = () => import("../pages/Landing.tsx");
const Landing = lazy(() => loadLanding().then((m) => ({ default: m.Landing })));

/**
 * Chromium and WebKit cache a failed dynamic import in the module map, so re-running `import()`
 * in-page fails again without a request. A reload refetches the chunk; all state is in the URL.
 */
const reload = (): void => window.location.reload();

/** Reserves space (same top rule as the landing) so the swap-in causes no layout shift above it. */
function LandingPlaceholder(props: { ref?: Ref<HTMLDivElement> }): JSX.Element {
  return <div ref={props.ref} className="min-h-[640px] border-t border-line" />;
}

function DeferredLanding(): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const rendered = useAppStore((s) => s.cells !== null);
  useEffect(() => {
    if (mounted || ref.current === null) return;
    const mount = (): void => setMounted(true);
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) mount();
    });
    io.observe(ref.current);
    window.addEventListener("scroll", mount, { once: true, passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", mount);
    };
  }, [mounted]);
  useEffect(() => {
    if (!rendered) return;
    const prefetch = (): void => void loadLanding();
    // WebKit has no requestIdleCallback.
    const idle = "requestIdleCallback" in window;
    let id = 0;
    // The output's 600 ms `.develop` clip reveal (index.css) is what grows into the LCP: idle time
    // during it would pull the landing chunk into the LCP window, so prefetch only after it.
    const wait = window.setTimeout(() => {
      id = idle ? requestIdleCallback(prefetch) : window.setTimeout(prefetch, 1);
    }, 700);
    return () => {
      window.clearTimeout(wait);
      if (idle) cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, [rendered]);
  if (!mounted) return <LandingPlaceholder ref={ref} />;
  return (
    <ErrorBoundary onRetry={reload}>
      <Suspense fallback={<LandingPlaceholder />}>
        <Landing />
      </Suspense>
    </ErrorBoundary>
  );
}

function Workspace(props: {
  mount: string;
  title: string;
  h1: string;
  lede: string;
  display?: boolean;
  aside?: ReactNode;
  children?: ReactNode;
}): JSX.Element {
  usePageMeta(props.title);
  return (
    <>
      <div className="mx-auto flex max-w-[1440px] items-end justify-start gap-10 px-4 pt-10 md:px-6 pb-8 md:pt-12">
        <div className="min-w-0">
          <h1 className={`text-h1 text-balance ${props.display === true ? "md:text-display" : ""}`}>
            {props.h1}
          </h1>
          <p className="mt-4 max-w-[52ch] text-body-lg text-pretty text-text-2">{props.lede}</p>
        </div>
        {props.aside}
      </div>
      <div data-mount={props.mount}>{props.children}</div>
    </>
  );
}

/**
 * Mounted only at lg+: a CSS-hidden instance would still claim the one animation lock.
 * 3.5 px glyphs (~169 px) and a 40 px lift keep the header row as tall as h1 + lede alone.
 */
function HeroMascot(): JSX.Element | null {
  const wide = useMediaQuery(WIDE_QUERY);
  // The stage ghost already reports working/error; the hero only rests or celebrates.
  const mood = useMascotMood() === "done" ? "done" : "idle";
  return wide ? <Mascot mood={mood} size={64} className="-mt-10 shrink-0 text-[3.5px]" /> : null;
}

function Page(props: { route: Route }): JSX.Element {
  const r = props.route;
  switch (r.kind) {
    case "home":
      return (
        <ErrorBoundary onRetry={reload}>
          <Suspense fallback={<RouteFallback />}>
            <Home />
          </Suspense>
        </ErrorBoundary>
      );
    case "image":
      return (
        <>
          <Workspace
            mount="image-workspace"
            title={strings.image.title}
            h1={strings.image.h1}
            lede={strings.image.valueProp}
            display
            aside={<HeroMascot />}
          >
            <ErrorBoundary onRetry={reload}>
              <Suspense fallback={<RouteFallback />}>
                <ImageWorkspace />
              </Suspense>
            </ErrorBoundary>
          </Workspace>
          <DeferredLanding />
        </>
      );
    case "text":
      return (
        <Workspace
          mount="text-workspace"
          title={strings.text.title}
          h1={strings.text.h1}
          lede={strings.text.valueProp}
        >
          <ErrorBoundary onRetry={reload}>
            <Suspense fallback={<TextWorkspaceSkeleton />}>
              <TextWorkspace />
            </Suspense>
          </ErrorBoundary>
        </Workspace>
      );
    case "privacy":
      return <Privacy />;
    case "about":
      return <About />;
    case "notFound":
      return <NotFound />;
  }
}

export function App(): JSX.Element {
  const route = useRoute();
  return (
    <div className="flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div aria-hidden="true" className="grain" />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-10 focus:bg-accent focus:px-4 focus:py-2.5 focus:text-label focus:text-accent-ink"
      >
        {strings.skipLink}
      </a>
      <Header route={route} />
      <main id="main" className="flex-1">
        <Page route={route} />
      </main>
      <Footer />
      {/* Room for the fixed export dock (/ below lg) so it never covers the footer's last links. */}
      {route.kind === "image" && (
        <div
          aria-hidden="true"
          className="h-[calc(4.5rem+env(safe-area-inset-bottom))] lg:hidden"
        />
      )}
    </div>
  );
}
