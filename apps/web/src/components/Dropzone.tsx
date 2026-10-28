import { type DragEvent, type JSX, type ReactNode, useState } from "react";

/**
 * Drop target for a whole workspace: a file dropped anywhere inside loads. While a file is held
 * over it, `data-dragover` is set so descendants can highlight with `group-data-dragover/drop:`.
 */
export function Dropzone(props: {
  onFile: (file: File) => void;
  className: string;
  children: ReactNode;
}): JSX.Element {
  const [over, setOver] = useState(false);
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
