import { type DragEvent, type JSX, type ReactNode, type RefObject, useState } from "react";

/** Drop target around `children`; files arrive via drop or the hidden picker `inputRef`. */
export function Dropzone(props: {
  label: string;
  onFile: (file: File) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  children: ReactNode;
}): JSX.Element {
  const [over, setOver] = useState(false);
  const accept = (e: DragEvent): void => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setOver(true);
  };
  return (
    <section
      aria-label={props.label}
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
      className="flex flex-col gap-3 h-full p-3 border border-line bg-surface data-[dragover]:border-accent data-[dragover]:border-dashed"
    >
      <input
        ref={props.inputRef}
        id="file-input"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file !== undefined) props.onFile(file);
          e.currentTarget.value = "";
        }}
      />
      {props.children}
    </section>
  );
}
