import { type JSX, lazy, type ReactNode, Suspense } from "react";
import { About } from "../pages/About.tsx";
import { Landing } from "../pages/Landing.tsx";
import { landing } from "../pages/landingCopy.ts";
import { NotFound } from "../pages/NotFound.tsx";
import { Privacy } from "../pages/Privacy.tsx";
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

function Workspace(props: {
  mount: string;
  title: string;
  h1: string;
  lede: string;
  children?: ReactNode;
}): JSX.Element {
  usePageMeta(props.title);
  return (
    <>
      <div className="max-w-screen-2xl mx-auto px-4 pt-4 pb-2">
        <h1 className="font-mono text-xl font-semibold">{props.h1}</h1>
        <p className="text-muted text-sm">{props.lede}</p>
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
            lede={landing.valueProp}
          >
            <ImageWorkspace />
          </Workspace>
          <Landing />
        </>
      );
    case "text":
      return (
        <Workspace
          mount="text-workspace"
          title={strings.text.title}
          h1={strings.text.h1}
          lede={landing.textValueProp}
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
    <div className="min-h-dvh flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-accent focus:text-accent-contrast focus:px-3 focus:py-2"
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
