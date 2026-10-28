import type { JSX, ReactNode } from "react";
import { About } from "../pages/About.tsx";
import { NotFound } from "../pages/NotFound.tsx";
import { Privacy } from "../pages/Privacy.tsx";
import { strings } from "../strings.ts";
import { ImageWorkspace } from "../workspaces/ImageWorkspace.tsx";
import { TextWorkspace } from "../workspaces/TextWorkspace.tsx";
import { Footer } from "./Footer.tsx";
import { Header } from "./Header.tsx";
import { usePageMeta } from "./pageMeta.ts";
import { type Route, useRoute } from "./router.ts";

function Workspace(props: {
  mount: string;
  title: string;
  h1: string;
  children?: ReactNode;
}): JSX.Element {
  usePageMeta(props.title);
  return (
    <>
      <h1 className="sr-only">{props.h1}</h1>
      <div data-mount={props.mount}>{props.children}</div>
    </>
  );
}

function Page(props: { route: Route }): JSX.Element {
  const r = props.route;
  switch (r.kind) {
    case "image":
      return (
        <Workspace mount="image-workspace" title={strings.image.title} h1={strings.image.h1}>
          <ImageWorkspace />
        </Workspace>
      );
    case "text":
      return (
        <Workspace mount="text-workspace" title={strings.text.title} h1={strings.text.h1}>
          <TextWorkspace />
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
