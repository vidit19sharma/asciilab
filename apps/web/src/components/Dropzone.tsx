import { type DragEvent, type JSX, type ReactNode, useEffect, useRef, useState } from "react";

/**
 * Drop target for a whole workspace: a file dropped inside it loads, and so does one dropped
 * anywhere else in the window (never navigating the tab to the file). While a file is held over
 * the zone, `data-dragover` is set so descendants can highlight with `group-data-dragover/drop:`.
 */
export function Dropzone(props: {
  onFile: (file: File) => void;
  className: string;
  children: ReactNode;
}): JSX.Element {
  const [over, setOver] = useState(false);
  const onFile = useRef(props.onFile);
  onFile.current = props.onFile;
  // The zone's own drop handler runs first and calls preventDefault(); the window handler only
  // takes drops nothing else claimed, so one drop is one load.
  useEffect(() => {
    const allow = (e: globalThis.DragEvent): void => e.preventDefault();
    const drop = (e: globalThis.DragEvent): void => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (file !== undefined) onFile.current(file);
    };
    window.addEventListener("dragover", allow);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", allow);
      window.removeEventListener("drop", drop);
    };
  }, []);
  const accept = (e: DragEvent): void => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setOver(true);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drag-and-drop is a pointer shortcut; the file picker and paste are the accessible paths
    <div
      onDragOver={accept}
      onDragEnter={accept}
      onDragLeave={(e) => {
        const to = e.relatedTarget;
        if (!(to instanceof Node && e.currentTarget.contains(to))) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file !== undefined) props.onFile(file);
      }}
      data-dragover={over || undefined}
      className={`group/drop ${props.className}`}
    >
      {props.children}
    </div>
  );
}
