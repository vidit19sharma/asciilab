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
import { About } from "../pages/About.tsx";
import { NotFound } from "../pages/NotFound.tsx";
import { Privacy } from "../pages/Privacy.tsx";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";
import { ImageWorkspace } from "../workspaces/ImageWorkspace.tsx";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { usePageMeta } from "./pageMeta.ts";
import { type Route, useRoute } from "./router.ts";

// The FIGlet fonts are the bulk of the bundle; keep them off the `/` critical path.
const TextWorkspace = lazy(() =>
  import("../workspaces/TextWorkspace.tsx").then((m) => ({ default: m.TextWorkspace })),
);

// The landing sits below the fold and renders its engine samples (5 modes + dither) on the main
// thread. Its chunk is prefetched once the demo render (the LCP) has landed and the browser is
// idle; it mounts only when the user scrolls or it enters the viewport, so neither the download
// nor the sample renders compete with the demo render.
const loadLanding = () => import("../pages/Landing.tsx");
const Landing = lazy(() => loadLanding().then((m) => ({ default: m.Landing })));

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
    const id = idle ? requestIdleCallback(prefetch) : window.setTimeout(prefetch, 1);
    return () => (idle ? cancelIdleCallback(id) : window.clearTimeout(id));
  }, [rendered]);
  if (!mounted) return <LandingPlaceholder ref={ref} />;
  return (
    <Suspense fallback={<LandingPlaceholder />}>
      <Landing />
    </Suspense>
  );
}

function Workspace(props: {
  mount: string;
  title: string;
  h1: string;
  lede: string;
  display?: boolean;
  children?: ReactNode;
}): JSX.Element {
  usePageMeta(props.title);
  return (
    <>
      <div className="mx-auto max-w-[1440px] px-6 pt-10 pb-8 md:pt-12">
        <h1 className={`text-h1 text-balance ${props.display === true ? "md:text-display" : ""}`}>
          {props.h1}
        </h1>
        <p className="mt-4 max-w-[52ch] text-body-lg text-pretty text-text-2">{props.lede}</p>
      </div>
      <div data-mount={props.mount}>{props.children}</div>
    </>
  );
}

function Page(props: { route: Route }): JSX.Element {
  const r = props.route;
  switch (r.kind) {
    case "image":
      return (
        <>
          <Workspace
            mount="image-workspace"
            title={strings.image.title}
            h1={strings.image.h1}
            lede={strings.image.valueProp}
            display
          >
            <ImageWorkspace />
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
          <Suspense fallback={null}>
            <TextWorkspace />
          </Suspense>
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
    <div className="flex min-h-dvh flex-col bg-bg">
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
    </div>
  );
}
