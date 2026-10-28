import type { JSX } from "react";
import {
  activeCells,
  activeError,
  activeNotice,
  activeRenderMs,
  activeStatus,
  activeStatusLabel,
  useAppStore,
} from "../state/store.ts";
import { strings } from "../strings.ts";

export function StatusLine(): JSX.Element {
  const cells = useAppStore(activeCells);
  const label = useAppStore(activeStatusLabel);
  const renderMs = useAppStore(activeRenderMs);
  const status = useAppStore(activeStatus);
  const notice = useAppStore(activeNotice);
  const error = useAppStore(activeError);
  const isImageTab = useAppStore((s) => s.tab === "image");
  const parts: string[] = [];
  if (cells !== null) parts.push(strings.status.line(cells.cols, cells.rows, label, renderMs ?? 0));
  if (status === "loading") parts.push(strings.status.loading);
  if (status === "rendering") parts.push(strings.status.rendering);
  if (notice !== null) parts.push(notice);
  const text = parts.join(" · ");
  return (
    <div className="font-mono text-xs min-h-5">
      <div aria-live="polite" title={text} className="text-muted truncate" data-testid="status">
        {text}
      </div>
      {isImageTab && (
        <div role="alert" className="text-accent">
          {error}
          {error === strings.errors.workerCrash && (
            <>
              {" "}
              <a href={strings.issuesUrl} rel="noreferrer" className="underline">
                {strings.errors.issueLink}
              </a>
              .
            </>
          )}
        </div>
      )}
    </div>
  );
}
