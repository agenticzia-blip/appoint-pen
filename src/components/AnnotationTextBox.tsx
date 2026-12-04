import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { TextAnnotation } from "@/lib/annotations";

interface AnnotationTextBoxProps {
  box: TextAnnotation;
  interactive: boolean;
  autoFocus: boolean;
  onChange: (id: string, patch: Partial<Pick<TextAnnotation, "x" | "y" | "width" | "height" | "text">>) => void;
  onRemove: (id: string) => void;
}

export function AnnotationTextBox({
  box,
  interactive,
  autoFocus,
  onChange,
  onRemove,
}: AnnotationTextBoxProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragOrigin = useRef<{ startX: number; startY: number; boxX: number; boxY: number } | null>(null);
  const resizeOrigin = useRef<{ startX: number; startY: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (autoFocus && interactive) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, interactive]);

  const handleMoveDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOrigin.current = { startX: e.clientX, startY: e.clientY, boxX: box.x, boxY: box.y };
  };

  const handleMoveMove = (e: PointerEvent<HTMLButtonElement>) => {
    const origin = dragOrigin.current;
    if (!origin) return;
    e.stopPropagation();
    onChange(box.id, {
      x: Math.max(0, origin.boxX + (e.clientX - origin.startX)),
      y: Math.max(0, origin.boxY + (e.clientY - origin.startY)),
    });
  };

  const handleMoveUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (!dragOrigin.current) return;
    e.stopPropagation();
    dragOrigin.current = null;
  };

  const handleResizeDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeOrigin.current = {
      startX: e.clientX,
      startY: e.clientY,
      width: box.width,
      height: box.height,
    };
  };

  const handleResizeMove = (e: PointerEvent<HTMLButtonElement>) => {
    const origin = resizeOrigin.current;
    if (!origin) return;
    e.stopPropagation();
    onChange(box.id, {
      width: Math.max(140, origin.width + (e.clientX - origin.startX)),
      height: Math.max(52, origin.height + (e.clientY - origin.startY)),
    });
  };

  const handleResizeUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (!resizeOrigin.current) return;
    e.stopPropagation();
    resizeOrigin.current = null;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.key === "Backspace" || e.key === "Delete") && box.text.length === 0) {
      e.preventDefault();
      e.stopPropagation();
      onRemove(box.id);
    }
  };

  return (
    <div
      data-annotation-textbox={box.id}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      className={`absolute flex flex-col rounded-md transition-colors ${
        interactive
          ? "pointer-events-auto border border-border/80 bg-card/70 shadow-sm backdrop-blur-[2px]"
          : "pointer-events-none border border-transparent bg-transparent"
      }`}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {interactive && (
        <div className="flex items-center justify-between border-b border-border/60 px-1.5 py-0.5 text-[11px] text-muted-foreground select-none">
          <button
            type="button"
            aria-label="Move text box"
            className="cursor-grab px-1 font-medium hover:text-foreground active:cursor-grabbing"
            onPointerDown={handleMoveDown}
            onPointerMove={handleMoveMove}
            onPointerUp={handleMoveUp}
          >
            ⋮⋮ Move
          </button>
          <button
            type="button"
            aria-label="Remove text box"
            className="rounded px-1 hover:bg-destructive/15 hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(box.id);
            }}
          >
            ✕
          </button>
        </div>
      )}

      {interactive ? (
        <textarea
          ref={textareaRef}
          value={box.text}
          placeholder="Type note…"
          aria-label="Annotation text"
          onChange={(e) => onChange(box.id, { text: e.target.value })}
          onKeyDown={handleKeyDown}
          style={{ color: box.color }}
          className="h-full w-full resize-none bg-transparent px-2 py-1.5 text-base font-medium leading-snug outline-none placeholder:text-muted-foreground/60"
        />
      ) : (
        <div
          style={{ color: box.color }}
          className="h-full w-full overflow-hidden whitespace-pre-wrap break-words px-2 py-1.5 text-base font-medium leading-snug"
        >
          {box.text}
        </div>
      )}

      {interactive && (
        <button
          type="button"
          aria-label="Resize text box"
          className="absolute right-0.5 bottom-0.5 cursor-nwse-resize px-1 text-[11px] leading-none text-muted-foreground hover:text-foreground select-none"
          onPointerDown={handleResizeDown}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeUp}
        >
          ↘
        </button>
      )}
    </div>
  );
}