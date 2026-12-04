import { useEffect, useRef, useState } from "react";
import { PenTool } from "lucide-react";
import { INK_COLORS, PEN_SIZES, type OverlayMode } from "@/lib/annotations";

interface PreviewTrayMenuProps {
  mode: OverlayMode;
  color: string;
  strokeWidth: number;
  hasItems: boolean;
  onToggleDraw: () => void;
  onEnterText: () => void;
  onSelectColor: (hex: string) => void;
  onSelectWidth: (width: number) => void;
  onUndo: () => void;
  onClear: () => void;
}

/**
 * Browser-preview stand-in for the Windows system tray menu.
 * Never rendered inside the Electron desktop app (where the native Windows Tray handles this).
 */
export function PreviewTrayMenu({
  mode,
  color,
  strokeWidth,
  hasItems,
  onToggleDraw,
  onEnterText,
  onSelectColor,
  onSelectWidth,
  onUndo,
  onClear,
}: PreviewTrayMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="fixed right-4 bottom-4 z-50 select-none"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {open && (
        <div
          role="menu"
          aria-label="System tray menu"
          className="tray-popover mb-2 w-60 rounded-lg p-1.5 text-xs"
        >
          <div className="px-2 py-1 text-[10px] font-medium tracking-wider uppercase opacity-60">
            Inkveil · System Tray Preview
          </div>

          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={mode === "draw"}
            onClick={() => {
              onToggleDraw();
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-ink-snow/10"
          >
            <span>{mode === "draw" ? "✓ Drawing Mode" : "Drawing Mode"}</span>
            <span className="font-mono text-[10px] opacity-60">Ctrl+Shift+P</span>
          </button>

          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={mode === "text"}
            onClick={() => {
              onEnterText();
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-ink-snow/10"
          >
            <span>{mode === "text" ? "✓ Text Mode" : "Text Mode"}</span>
            <span className="font-mono text-[10px] opacity-60">Ctrl+T</span>
          </button>

          <div className="my-1 h-px bg-ink-snow/12" />

          <div className="px-2 py-1">
            <div className="mb-1.5 text-[10px] opacity-60">Ink Color</div>
            <div className="flex items-center gap-1.5">
              {INK_COLORS.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  aria-label={`Color ${swatch.label}`}
                  onClick={() => onSelectColor(swatch.hex)}
                  style={{ backgroundColor: swatch.hex }}
                  className={`h-5 w-5 rounded-full border transition-transform ${
                    color === swatch.hex
                      ? "scale-110 border-ink-snow ring-1 ring-ink-snow/60"
                      : "border-ink-snow/25 hover:scale-105"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="px-2 py-1">
            <div className="mb-1.5 text-[10px] opacity-60">Pen Size</div>
            <div className="grid grid-cols-3 gap-1">
              {PEN_SIZES.map((size) => (
                <button
                  key={size.id}
                  type="button"
                  onClick={() => onSelectWidth(size.width)}
                  className={`rounded px-2 py-1 text-center transition-colors ${
                    strokeWidth === size.width
                      ? "bg-ink-snow/20 font-medium"
                      : "opacity-70 hover:bg-ink-snow/10 hover:opacity-100"
                  }`}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          <div className="my-1 h-px bg-ink-snow/12" />

          <button
            type="button"
            disabled={!hasItems}
            onClick={() => {
              onUndo();
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-ink-snow/10 disabled:opacity-35"
          >
            <span>Undo</span>
            <span className="font-mono text-[10px] opacity-60">Ctrl+Z</span>
          </button>

          <button
            type="button"
            disabled={!hasItems}
            onClick={() => {
              onClear();
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left hover:bg-ink-snow/10 disabled:opacity-35"
          >
            <span>Clear Screen</span>
          </button>
        </div>
      )}

      <button
        type="button"
        aria-label="Open system tray menu"
        title="System Tray Menu (in Windows this lives in your taskbar tray)"
        onClick={() => setOpen((v) => !v)}
        className="tray-popover flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-105"
      >
        <PenTool className="h-4 w-4" style={{ color }} />
      </button>
    </div>
  );
}