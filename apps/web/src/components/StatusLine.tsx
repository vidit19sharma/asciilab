import { Info, WarningCircle } from "@phosphor-icons/react";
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
  const live = useAppStore((s) => s.camera === "live");
  const parts: string[] = [];
  if (cells !== null) parts.push(strings.status.line(cells.cols, cells.rows, label, renderMs ?? 0));
  if (status === "loading") parts.push(strings.status.loading);
  if (status === "rendering") parts.push(strings.status.rendering);
  const readout = parts.join(" · ");
  return (
    <div className="flex min-h-5 flex-col px-1">
      <div
        aria-live={live ? "off" : "polite"}
        title={notice === null ? readout : `${readout} · ${notice}`}
        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-readout text-text-2"
        data-testid="status"
      >
        {readout !== "" && <span className="truncate">{readout}</span>}
        {notice !== null && (
          <span className="inline-flex items-center gap-1.5 font-sans text-caption">
            <Info size={16} weight="bold" aria-hidden="true" className="shrink-0" />
            {notice}
          </span>
        )}
      </div>
      {isImageTab && (
        <div
          role="alert"
          className="flex items-start gap-1.5 text-caption text-danger not-empty:mt-1"
        >
          {error !== null && (
            <>
              <WarningCircle
                size={16}
                weight="bold"
                aria-hidden="true"
                className="mt-px shrink-0"
              />
              <span>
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
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
