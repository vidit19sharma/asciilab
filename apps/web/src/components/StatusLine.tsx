import type { JSX } from "react";
import { useAppStore } from "../state/store.ts";
import { strings } from "../strings.ts";

export function StatusLine(): JSX.Element {
  const cells = useAppStore((s) => s.cells);
  const mode = useAppStore((s) => s.settings.options.mode);
  const renderMs = useAppStore((s) => s.renderMs);
  const status = useAppStore((s) => s.status);
  const notice = useAppStore((s) => s.notice);
  const error = useAppStore((s) => s.error);
  const parts: string[] = [];
  if (cells !== null) parts.push(strings.status.line(cells.cols, cells.rows, mode, renderMs ?? 0));
  if (status === "loading") parts.push(strings.status.loading);
  if (status === "rendering") parts.push(strings.status.rendering);
  if (notice !== null) parts.push(notice);
  const text = parts.join(" · ");
  return (
    <div className="font-mono text-xs min-h-5">
      <div aria-live="polite" title={text} className="text-muted truncate" data-testid="status">
        {text}
      </div>
      <div role="alert" className="text-accent">
        {error}
        {error === strings.errors.workerCrash && (
          <>
            {" "}
            <a href={strings.issuesUrl} rel="noreferrer" className="underline">
              {strings.errors.issueLink}
            </a>
          </>
        )}
      </div>
    </div>
  );
}
